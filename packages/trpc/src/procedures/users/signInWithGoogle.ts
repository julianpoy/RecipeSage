import { SessionDTO, sessionDTOSchema } from "@recipesage/prisma";
import { publicProcedure } from "../../trpc";
import { z } from "zod";
import { OAuth2Client } from "google-auth-library";
import { TRPCError } from "@trpc/server";
import {
  SessionType,
  generateSession,
  config,
  metrics,
} from "@recipesage/util/server/general";
import { findOrCreateUserByVerifiedEmail } from "@recipesage/util/server/trpc";

export const signInWithGoogle = publicProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/users/signInWithGoogle",
      tags: ["users"],
      summary:
        "Authenticate with a Google ID token and receive a session token",
      protect: false,
      errorResponses: {
        400: "The credential is missing a verified email",
        404: "An account with that email address was not found",
        409: "The account has a password that must be reset before signing in with an SSO provider",
        500: "Internal server error",
      },
    },
  })
  .input(
    z.object({
      clientId: z.string().optional(),
      credential: z.string(),
      allowRegistration: z.boolean().default(true),
    }),
  )
  .output(sessionDTOSchema)
  .mutation(async ({ input }) => {
    if (!config.google.gsi.clientId || !config.google.gsi.clientSecret) {
      throw new Error("GSI clientId or clientSecret missing");
    }

    const client = new OAuth2Client(
      config.google.gsi.clientId,
      config.google.gsi.clientSecret,
    );
    const ticket = await client.verifyIdToken({
      idToken: input.credential,
      audience: config.google.gsi.clientId,
    });
    const payload = ticket.getPayload();
    const email = payload?.email;
    if (!email || !payload?.email_verified) {
      throw new TRPCError({
        message: "Invalid clientId or credential",
        code: "BAD_REQUEST",
      });
    }

    const { user, isNewUser } = await findOrCreateUserByVerifiedEmail({
      verifiedEmail: email,
      name: email.split("@")[0],
      allowRegistration: input.allowRegistration,
    });

    const session = await generateSession(user.id, SessionType.User);

    if (isNewUser) {
      metrics.userCreated.inc({
        auth_type: "google",
      });
    } else {
      metrics.userLogin.inc({
        auth_type: "google",
      });
    }

    return {
      token: session.token,
      userId: session.userId,
      email: user.email,
      isNewUser,
    } satisfies SessionDTO;
  });
