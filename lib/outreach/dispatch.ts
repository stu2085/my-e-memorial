export type Envelope = {
  id: string;
  to: string;
  subject: string;
  text: string;
};
type Store = {
  reserve: () => Promise<{ id: string } | null>;
  confirm: (id: string) => Promise<Envelope | null>;
  finish: (id: string, outcome: string) => Promise<void>;
};
export async function dispatchOne(
  store: Store,
  submit: (mail: Envelope) => Promise<boolean>,
) {
  const task = await store.reserve();
  if (!task) return "idle";
  const mail = await store.confirm(task.id);
  if (!mail) {
    await store.finish(task.id, "cancelled");
    return "cancelled";
  }
  let result = "uncertain";
  try {
    result = (await submit(mail)) ? "accepted" : "failed";
  } catch {
    // A disconnect can happen after acceptance. Do not retry.
  }
  await store.finish(task.id, result);
  return result;
}
