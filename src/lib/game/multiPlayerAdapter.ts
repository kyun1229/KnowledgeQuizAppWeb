export type MultiCommand =
  | { type: "start_game"; qbid: string }
  | { type: "ready"; room_id: string; user_uid: string }
  | { type: "chatSend"; chatSendMsg: string; highLight?: boolean }
  | { type: "request_state_sync" }
  | { type: "quiz_displayed" }
  | { type: "go_to_result" };

export function dispatchMultiCommand(command: MultiCommand): void {
  window.dispatchEvent(new CustomEvent("kqa-multi-command", { detail: command }));
}
