import { cookies } from "next/headers";
import { EDITOR_COOKIE, isEditorToken } from "@/lib/editor-auth";

export async function requireEditor() {
  const password = process.env.EDITOR_PASSWORD;
  const jar = await cookies();
  return isEditorToken(jar.get(EDITOR_COOKIE)?.value, password);
}
