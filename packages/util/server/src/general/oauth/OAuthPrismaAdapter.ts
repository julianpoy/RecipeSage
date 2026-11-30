import { createHash } from "node:crypto";
import type { Adapter, AdapterPayload } from "oidc-provider";
import { prisma, Prisma } from "@recipesage/prisma";
import { z } from "zod";

const storedPayloadSchema = z.custom<AdapterPayload>(
  (value) =>
    typeof value === "object" && value !== null && !Array.isArray(value),
);

const REPLAY_DETECTION_MODEL = "ReplayDetection";
const GRANT_MODEL = "Grant";
const MODELS_WITH_SECRET_IDS = new Set([
  "AccessToken",
  "AuthorizationCode",
  "RefreshToken",
]);

const toEpochSeconds = (date: Date) => Math.floor(date.getTime() / 1000);

const hashSecretId = (id: string) =>
  createHash("sha256").update(id).digest("hex");

export class OAuthPrismaAdapter implements Adapter {
  private readonly hasSecretIds: boolean;

  constructor(private readonly model: string) {
    this.hasSecretIds = MODELS_WITH_SECRET_IDS.has(model);
  }

  private toStoredId(id: string) {
    return this.hasSecretIds ? hashSecretId(id) : id;
  }

  private buildRecordData(payload: AdapterPayload, expiresIn?: number) {
    const storedPayload = this.hasSecretIds
      ? {
          ...payload,
          jti: undefined,
        }
      : payload;

    return {
      payload: JSON.stringify(storedPayload),
      grantId: payload.grantId ?? null,
      uid: payload.uid ?? null,
      userId: payload.accountId ?? null,
      clientId: payload.clientId ?? payload.client_id ?? null,
      expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
    };
  }

  private toPayload(record: {
    payload: string;
    expiresAt: Date | null;
    consumedAt: Date | null;
  }): AdapterPayload | undefined {
    if (record.expiresAt && record.expiresAt < new Date()) return undefined;

    const payload = storedPayloadSchema.parse(JSON.parse(record.payload));

    if (record.consumedAt) {
      return {
        ...payload,
        consumed: toEpochSeconds(record.consumedAt),
      };
    }

    return payload;
  }

  async upsert(id: string, payload: AdapterPayload, expiresIn?: number) {
    const data = this.buildRecordData(payload, expiresIn);

    if (this.model === REPLAY_DETECTION_MODEL) {
      await this.insertReplayDetection(id, data);
      return;
    }

    const storedId = this.toStoredId(id);
    await prisma.oAuthRecord.upsert({
      where: {
        model_id: {
          model: this.model,
          id: storedId,
        },
      },
      create: {
        model: this.model,
        id: storedId,
        ...data,
      },
      update: data,
    });
  }

  private async insertReplayDetection(
    id: string,
    data: ReturnType<OAuthPrismaAdapter["buildRecordData"]>,
  ) {
    try {
      await prisma.oAuthRecord.create({
        data: {
          model: this.model,
          id,
          ...data,
        },
      });
    } catch (e) {
      if (
        !(e instanceof Prisma.PrismaClientKnownRequestError) ||
        e.code !== "P2002"
      ) {
        throw e;
      }

      const { count } = await prisma.oAuthRecord.updateMany({
        where: {
          model: this.model,
          id,
          expiresAt: {
            lt: new Date(),
          },
        },
        data,
      });

      if (count === 0) {
        throw new Error("Replay detected", { cause: e });
      }
    }
  }

  async find(id: string) {
    const record = await prisma.oAuthRecord.findUnique({
      where: {
        model_id: {
          model: this.model,
          id: this.toStoredId(id),
        },
      },
    });
    if (!record) return undefined;

    const payload = this.toPayload(record);
    if (!payload) return undefined;

    if (this.hasSecretIds) {
      return {
        ...payload,
        jti: id,
      };
    }

    if (this.model === GRANT_MODEL && record.expiresAt) {
      return {
        ...payload,
        exp: toEpochSeconds(record.expiresAt),
      };
    }

    return payload;
  }

  async findByUserCode() {
    return undefined;
  }

  async findByUid(uid: string) {
    const record = await prisma.oAuthRecord.findFirst({
      where: {
        model: this.model,
        uid,
      },
    });
    if (!record) return undefined;

    return this.toPayload(record);
  }

  async consume(id: string) {
    const { count } = await prisma.oAuthRecord.updateMany({
      where: {
        model: this.model,
        id: this.toStoredId(id),
        consumedAt: null,
      },
      data: {
        consumedAt: new Date(),
      },
    });

    if (count === 0) {
      throw new Error("Record was already consumed or does not exist");
    }
  }

  async destroy(id: string) {
    await prisma.oAuthRecord.deleteMany({
      where: {
        model: this.model,
        id: this.toStoredId(id),
      },
    });
  }

  async revokeByGrantId(grantId: string) {
    await prisma.oAuthRecord.deleteMany({
      where: {
        model: this.model,
        grantId,
      },
    });
  }
}
