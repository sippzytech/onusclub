import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { BusinessProfileInput, BusinessProfileResult } from "@onusclub/shared";
import { ApiCallError, apiFetch, SESSION_COOKIE } from "@/lib/api";

// Setup's first screen: names the business and creates its public link.
export async function PUT(req: Request): Promise<NextResponse> {
  const jwt = cookies().get(SESSION_COOKIE)?.value;
  if (!jwt) return NextResponse.json({ error: "not authenticated" }, { status: 401 });

  let body: BusinessProfileInput;
  try {
    body = (await req.json()) as BusinessProfileInput;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  try {
    const result = await apiFetch<BusinessProfileResult>("/v1/me/business", {
      method: "PUT",
      body,
      jwt,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ApiCallError) {
      return NextResponse.json(
        { error: typeof err.body === "string" ? err.body : err.body.error.message },
        { status: err.status }
      );
    }
    return NextResponse.json({ error: "could not save" }, { status: 500 });
  }
}
