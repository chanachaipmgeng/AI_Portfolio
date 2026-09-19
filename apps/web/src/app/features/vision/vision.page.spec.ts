import { cameraErrorKey } from './vision.page';

describe('cameraErrorKey', () => {
  it('maps permission errors', () => {
    expect(cameraErrorKey(new DOMException('denied', 'NotAllowedError'))).toBe('vision.camDenied');
  });

  it('maps missing / mismatched devices', () => {
    expect(cameraErrorKey(new DOMException('none', 'NotFoundError'))).toBe('vision.camNotFound');
    expect(cameraErrorKey(new DOMException('c', 'OverconstrainedError'))).toBe('vision.camNotFound');
  });

  it('maps a busy device and insecure contexts', () => {
    expect(cameraErrorKey(new DOMException('busy', 'NotReadableError'))).toBe('vision.camBusy');
    expect(cameraErrorKey(new DOMException('http', 'SecurityError'))).toBe('vision.camInsecure');
  });

  it('falls back to a generic key for unknown failures', () => {
    expect(cameraErrorKey(new Error('boom'))).toBe('vision.camGeneric');
    expect(cameraErrorKey('string')).toBe('vision.camGeneric');
  });
});
