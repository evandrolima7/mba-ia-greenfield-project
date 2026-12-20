import { InvalidVideoError, parseProbe } from './video-media';

describe('video metadata', () => {
  it('uses the video stream rather than an attached picture', () => {
    const result = parseProbe(
      {
        format: { format_name: 'mov,mp4', duration: '2.750' },
        streams: [
          {
            index: 0,
            codec_type: 'video',
            codec_name: 'mjpeg',
            disposition: { attached_pic: 1 },
          },
          {
            index: 1,
            codec_type: 'video',
            codec_name: 'h264',
            width: 320,
            height: 180,
          },
          { index: 2, codec_type: 'audio', codec_name: 'aac' },
        ],
      },
      'video/mp4',
    );
    expect(result).toEqual({
      durationMs: 2750,
      streamIndex: 1,
      metadata: {
        format: 'mov,mp4',
        width: 320,
        height: 180,
        videoCodec: 'h264',
        audioCodecs: ['aac'],
      },
    });
  });

  it('rejects incompatible or invalid media', () => {
    const input = {
      format: { format_name: 'matroska,webm', duration: '1' },
      streams: [
        {
          index: 0,
          codec_type: 'video',
          codec_name: 'vp9',
          width: 320,
          height: 180,
        },
      ],
    };
    expect(() => parseProbe(input, 'video/mp4')).toThrow(InvalidVideoError);
    expect(parseProbe(input, 'video/webm').durationMs).toBe(1000);
    expect(() =>
      parseProbe(
        { ...input, format: { ...input.format, duration: 'NaN' } },
        'video/webm',
      ),
    ).toThrow(InvalidVideoError);
  });
});
