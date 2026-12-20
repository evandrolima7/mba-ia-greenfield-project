import { DomainException } from '../common/exceptions/domain.exception';

const VIDEO_ERRORS = {
  VIDEO_CHANNEL_NOT_FOUND: [404, 'Video channel not found'],
  VIDEO_NOT_FOUND: [404, 'Video not found'],
  VIDEO_INVALID_PART: [400, 'Part number exceeds the upload part count'],
  VIDEO_UPLOAD_CLOSED: [409, 'Video upload is closed'],
  VIDEO_UPLOAD_EXPIRED: [409, 'Video upload has expired'],
  VIDEO_UPLOAD_INCOMPLETE: [409, 'Upload does not contain the expected parts'],
  VIDEO_NOT_READY: [409, 'Video is not ready'],
  VIDEO_STORAGE_UNAVAILABLE: [503, 'Video storage temporarily unavailable'],
} as const;

export class VideoException extends DomainException {
  constructor(code: keyof typeof VIDEO_ERRORS) {
    const [status, message] = VIDEO_ERRORS[code];
    super(code, status, message);
  }
}
