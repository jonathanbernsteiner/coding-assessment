/** The member list read once per store instance (the Submissions rows, the review's notes and the Team page all ask); a change to a member forgets it. */
import { createReadMemo } from "../../storage/read-memo.ts";
import type { TeamStore } from "../store.ts";

export function withMemberListOnce(store: TeamStore): TeamStore {
  const memo = createReadMemo();
  const { members } = store;
  return {
    ...store,
    members: {
      ...members,
      list: memo.read("members.list", () => members.list()),
      insert: memo.write((member) => members.insert(member)),
      update: memo.write((id, changes) => members.update(id, changes)),
      remove: memo.write((id) => members.remove(id)),
    },
  };
}
