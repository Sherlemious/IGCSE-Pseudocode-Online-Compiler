/** A null database answer still needs its first save, even for an empty starter. */
export function createAnswerSaves(
  questions: readonly { questionId: string; savedCode: string | null }[],
  write: (questionId: string, code: string) => Promise<void>,
) {
  const confirmed = new Map(questions.map((q) => [q.questionId, q.savedCode]));
  const drafts = new Map<string, string>();
  const inFlight = new Map<string, string>();
  let queue = Promise.resolve();

  function edit(id: string, code: string) {
    if (!inFlight.has(id) && confirmed.get(id) === code) drafts.delete(id);
    else drafts.set(id, code);
  }

  async function saveDrafts() {
    let failure: unknown;
    for (const [id, code] of [...drafts]) {
      if (drafts.get(id) !== code) continue;
      try {
        if (confirmed.get(id) !== code) {
          inFlight.set(id, code);
          await write(id, code);
          confirmed.set(id, code);
        }
        if (drafts.get(id) === code) drafts.delete(id);
      } catch (error) {
        // A dropped response can mean the server applied the write.
        confirmed.delete(id);
        failure ??= error || new Error('Could not save your answer.');
      } finally {
        inFlight.delete(id);
      }
    }
    if (failure) throw failure;
  }

  return {
    edit,
    invalidate(id: string) { confirmed.delete(id); },
    flush() {
      // Check for changes after the previous autosave has settled. A failed
      // draft remains pending, including when another question is active.
      queue = queue.then(saveDrafts, saveDrafts);
      return queue;
    },
    takeForPageHide() {
      const pending = [...drafts].filter(([id, code]) => inFlight.get(id) !== code);
      for (const [id] of pending) {
        confirmed.delete(id);
        drafts.delete(id);
      }
      return pending;
    },
  };
}
