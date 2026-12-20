import { describe, expect, it, vi } from 'vitest';
import { createAnswerSaves } from './answerSaves';

const questions = [
  { questionId: 'a', savedCode: 'saved' },
  { questionId: 'b', savedCode: null },
];

describe('exam answer saves', () => {
  it('skips confirmed answers and saves an untouched starter just once', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const saves = createAnswerSaves(questions, write);
    for (const id of ['a', 'b', 'b']) {
      saves.edit(id, id === 'a' ? 'saved' : '');
      await saves.flush();
    }
    expect(write.mock.calls).toEqual([['b', '']]);
    saves.invalidate('b');
    saves.edit('b', '');
    await saves.flush();
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('waits for autosave before grading and reuses the result on submit', async () => {
    let finish!: () => void;
    const write = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const saves = createAnswerSaves(questions, write);
    saves.edit('a', 'edited');
    const auto = saves.flush();
    await Promise.resolve();
    saves.edit('a', 'edited');
    const grade = saves.flush();
    expect(saves.takeForPageHide()).toEqual([]);
    finish();
    await Promise.all([auto, grade]);
    saves.edit('a', 'edited');
    await saves.flush();
    expect(write.mock.calls).toHaveLength(1);
  });

  it('keeps reversions made during a save and skips reversions before autosave', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const saves = createAnswerSaves(questions, write);
    saves.edit('a', 'temporary');
    saves.edit('a', 'saved');
    await saves.flush();
    saves.edit('a', 'changed');
    const auto = saves.flush();
    await Promise.resolve();
    saves.edit('a', 'saved');
    await Promise.all([auto, saves.flush()]);
    expect(write.mock.calls).toEqual([['a', 'changed'], ['a', 'saved']]);
  });

  it('retries a failed autosave when submitting from another question', async () => {
    const write = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const saves = createAnswerSaves(questions, write);
    saves.edit('b', 'answer');
    const auto = saves.flush();
    saves.edit('a', 'saved');
    const submit = saves.flush();
    await expect(auto).rejects.toThrow('offline');
    await submit;
    expect(write.mock.calls).toEqual([['b', 'answer'], ['b', 'answer']]);
  });
});
