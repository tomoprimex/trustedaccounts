import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminRecipients } from "@/lib/email";
import { errorResponse, requireAdmin } from "@/lib/payments/route-helpers";

export const dynamic = "force-dynamic";

/** Read-only view of the email configuration (values live in the hosting environment variables). */
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    return NextResponse.json({
      success: true,
      email: {
        configured: Boolean(process.env.RESEND_API_KEY),
        from: process.env.EMAIL_FROM || null,
        recipients: await adminRecipients(createAdminClient()),
        recipientsFromEnv: Boolean(process.env.ADMIN_NOTIFICATION_EMAILS),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
