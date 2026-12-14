// Short lateral camera feedback. No camera rotation, cumulative drift or simulation changes.
const DURATION = 0.14;
export const MAX_SHAKE = 0.065;

export class CameraImpulse {
  private elapsed = DURATION;
  private strength = 0;
  kick(strength: number) {
    if (strength <= 0) return;
    this.strength = Math.min(1, Math.max(this.strength * (1 - this.elapsed / DURATION), strength));
    this.elapsed = 0;
  }
  reset() {
    this.elapsed = DURATION;
    this.strength = 0;
  }
  step(dt: number, reducedMotion: boolean) {
    if (reducedMotion || dt <= 0) {
      this.reset();
      return 0;
    }
    this.elapsed = Math.min(DURATION, this.elapsed + dt);
    if (this.elapsed >= DURATION) return 0;
    const t = this.elapsed / DURATION;
    return MAX_SHAKE * this.strength * Math.sin(t * Math.PI * 2) * (1 - t) ** 2;
  }
}
