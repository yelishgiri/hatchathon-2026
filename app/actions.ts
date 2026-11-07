"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";

// Every page reads the engagement through a cache tagged "engagement". After an upload or
// a reset, expire it and redirect so the browser drops pages rendered for the old client.
export async function refreshEngagement() {
  updateTag("engagement");
  redirect("/");
}
