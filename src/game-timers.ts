// UI deadlines use active game time, including cutscenes, independent of train time.
export class GameTimers {
  now = 0;
  private nextId = 0;
  private pending = new Map<number, { at: number; run: () => void }>();

  schedule(run: () => void, delay: number) {
    const id = ++this.nextId;
    this.pending.set(id, { at: this.now + delay, run });
    return id;
  }

  cancel(id: number) {
    this.pending.delete(id);
  }

  advance(ms: number) {
    this.now += ms;
    if (!this.pending.size) return;
    for (const [id, task] of [...this.pending]) {
      if (task.at <= this.now && this.pending.delete(id)) task.run();
    }
  }
}
