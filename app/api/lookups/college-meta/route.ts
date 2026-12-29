import { NextResponse } from "next/server";
import { getCollegeLookupOptions } from "@/app/lib/collegeLookups";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getCollegeLookupOptions();
  return NextResponse.json(data);
}
