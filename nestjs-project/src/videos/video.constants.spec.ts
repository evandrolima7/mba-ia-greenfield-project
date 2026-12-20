import {
  MAX_VIDEO_SIZE,
  VIDEO_PART_SIZE,
  partCount,
  partSize,
} from './video.constants';

describe('multipart sizing', () => {
  it('splits the maximum video into 160 complete parts', () => {
    expect(partCount(MAX_VIDEO_SIZE)).toBe(160);
    expect(partSize(MAX_VIDEO_SIZE, 160)).toBe(VIDEO_PART_SIZE);
  });

  it('retains exact lengths for single and final parts', () => {
    expect(partCount(1)).toBe(1);
    expect(partSize(1, 1)).toBe(1);
    expect(partCount(VIDEO_PART_SIZE + 5)).toBe(2);
    expect(partSize(VIDEO_PART_SIZE + 5, 1)).toBe(VIDEO_PART_SIZE);
    expect(partSize(VIDEO_PART_SIZE + 5, 2)).toBe(5);
  });
});
