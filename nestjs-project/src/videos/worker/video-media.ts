import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { VideoContentType, VideoMetadata } from '../video.constants';

const run = promisify(execFile);
const inputRestrictions = [
  '-protocol_whitelist',
  'file,pipe',
  '-format_whitelist',
  'mov,matroska,webm',
];

interface ProbeStream {
  index: number;
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  disposition?: { attached_pic?: number };
}

interface ProbeResult {
  format?: { format_name?: string; duration?: string };
  streams?: ProbeStream[];
}

export class InvalidVideoError extends Error {}

export function parseProbe(result: ProbeResult, contentType: VideoContentType) {
  const streams = result.streams ?? [];
  const video = streams.find(
    (stream) =>
      stream.codec_type === 'video' && !stream.disposition?.attached_pic,
  );
  const audioCodecs = streams
    .filter(({ codec_type }) => codec_type === 'audio')
    .map(({ codec_name }) => codec_name ?? 'unknown');
  const format = result.format?.format_name ?? '';
  const durationMs = Math.round(Number(result.format?.duration) * 1000);
  const formats = format.split(',');
  const mp4 = contentType === 'video/mp4';
  const matchesFormat = mp4
    ? formats.includes('mp4')
    : formats.includes('webm');
  const videoCodecs = mp4 ? ['h264'] : ['vp8', 'vp9'];
  const supportedAudio = mp4 ? ['aac'] : ['opus', 'vorbis'];
  if (
    !video?.width ||
    !video.height ||
    !video.codec_name ||
    !matchesFormat ||
    !videoCodecs.includes(video.codec_name) ||
    !audioCodecs.every((codec) => supportedAudio.includes(codec)) ||
    !Number.isSafeInteger(durationMs) ||
    durationMs < 1
  ) {
    throw new InvalidVideoError(
      'Unsupported video container, codecs or duration',
    );
  }

  const metadata: VideoMetadata = {
    format,
    width: video.width,
    height: video.height,
    videoCodec: video.codec_name,
    audioCodecs,
  };
  return { durationMs, metadata, streamIndex: video.index };
}

function throwMediaError(error: unknown): never {
  if (
    error instanceof Error &&
    'code' in error &&
    typeof error.code === 'number' &&
    error.code > 0
  ) {
    throw new InvalidVideoError('FFmpeg could not decode the video');
  }
  throw error;
}

export async function inspectVideo(
  path: string,
  contentType: VideoContentType,
) {
  const { stdout } = await run(
    'ffprobe',
    [
      '-v',
      'error',
      ...inputRestrictions,
      '-show_entries',
      'format=format_name,duration:stream=index,codec_type,codec_name,width,height:stream_disposition=attached_pic',
      '-of',
      'json',
      path,
    ],
    { timeout: 60_000, maxBuffer: 1024 * 1024 },
  ).catch(throwMediaError);
  return parseProbe(JSON.parse(stdout) as ProbeResult, contentType);
}

export async function createThumbnail(path: string, streamIndex: number) {
  const { stdout } = await run(
    'ffmpeg',
    [
      '-v',
      'error',
      '-nostdin',
      ...inputRestrictions,
      '-threads',
      '1',
      '-i',
      path,
      '-map',
      `0:${streamIndex}`,
      '-vf',
      'scale=min(640\\,iw):-1',
      '-frames:v',
      '1',
      '-threads',
      '1',
      '-c:v',
      'mjpeg',
      '-f',
      'image2pipe',
      'pipe:1',
    ],
    { encoding: 'buffer', timeout: 60_000, maxBuffer: 4 * 1024 * 1024 },
  ).catch(throwMediaError);
  if (stdout.length === 0)
    throw new InvalidVideoError('Video has no decodable frame');
  return stdout;
}
