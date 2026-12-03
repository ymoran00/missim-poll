import { NextResponse } from "next/server";
import { EDITOR_COOKIE, EDITOR_MAX_AGE, editorSessionToken, safeEqual } from "@/lib/editor-auth";

export async function POST(request: Request) {
  const password = process.env.EDITOR_PASSWORD;
  if (!password) {
    return NextResponse.json({ ok: false, error: "העורך לא הוגדר" }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "בקשה לא תקינה" }, { status: 400 });
  }

  const given = typeof body === "object" && body && "password" in body ? body.password : undefined;
  if (typeof given !== "string" || !safeEqual(given, password)) {
    return NextResponse.json({ ok: false, error: "הסיסמה שגויה" }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: EDITOR_COOKIE,
    value: editorSessionToken(password),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: EDITOR_MAX_AGE,
  });
  return response;
}
