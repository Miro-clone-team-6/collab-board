import { Injectable } from "@nestjs/common";
import type { BoardId } from "@packages/contracts";

type BoardAccessState = { version: number; joins: number; changes: number };
type InvalidateSockets = (boardId: BoardId, userId?: string) => void;

@Injectable()
export class BoardAccessChanges {
  private readonly states = new Map<BoardId, BoardAccessState>();
  private invalidateSockets?: InvalidateSockets;

  onInvalidate(invalidate: InvalidateSockets): void {
    this.invalidateSockets = invalidate;
  }

  isChanging(boardId: BoardId): boolean {
    return (this.states.get(boardId)?.changes ?? 0) > 0;
  }

  trackJoin(boardId: BoardId) {
    const state = this.getState(boardId);
    if (state.changes > 0) return null;

    const version = state.version;
    state.joins++;
    return {
      isCurrent: () => state.version === version && state.changes === 0,
      release: () => {
        state.joins--;
        this.releaseState(boardId, state);
      },
    };
  }

  beginChange(boardId: BoardId, userId?: string): (invalidate: boolean) => void {
    const state = this.getState(boardId);
    state.version++;
    state.changes++;

    return (invalidate) => {
      // Возобновляем операции только после синхронного удаления сокетов из комнаты.
      if (invalidate) this.invalidateSockets?.(boardId, userId);
      state.changes--;
      this.releaseState(boardId, state);
    };
  }

  private getState(boardId: BoardId): BoardAccessState {
    const state = this.states.get(boardId) ?? { version: 0, joins: 0, changes: 0 };
    this.states.set(boardId, state);
    return state;
  }

  private releaseState(boardId: BoardId, state: BoardAccessState): void {
    if (state.joins === 0 && state.changes === 0) this.states.delete(boardId);
  }
}
