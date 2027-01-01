import { DBSchema, IDBPDatabase, openDB } from "idb";
import * as Sentry from "@sentry/browser";
import type {
  AssistantMessageSummary,
  JobSummary,
  LabelGroupSummary,
  LabelSummary,
  MealPlanItemSummary,
  MealPlanSummaryWithItems,
  RecipeSummary,
  SessionDTO,
  ShoppingListItemSummary,
  ShoppingListSummaryWithItems,
  UserPublic,
} from "@recipesage/prisma";
import { trpcClient as trpc } from "../trpcClient";
import { getLocalDbUpgradeMessages } from "./localDbUpgradeMessages";
import { localDBMigration_1 } from "./migrations/localDBMigration_1";
import { localDBMigration_2 } from "./migrations/localDBMigration_2";
import { localDBMigration_3 } from "./migrations/localDBMigration_3";

export enum ObjectStoreName {
  Recipes = "recipes",
  Labels = "labels",
  LabelGroups = "labelGroups",
  ShoppingLists = "shoppingLists",
  PendingShoppingListItemUpdates = "pendingShoppingListItemUpdates",
  MealPlans = "mealPlans",
  PendingMealPlanItemUpdates = "pendingMealPlanItemUpdates",
  UserProfiles = "userProfiles",
  AssistantMessages = "assistantMessages",
  Jobs = "jobs",
  KV = "kvStore",
}

export enum KVStoreKeys {
  Session = "session",
  RecipeSearchIndex = "recipeSearchIndex",
  RecipeSearchIndexVersion = "recipeSearchIndexVersion",
  LastSync = "lastSync",
  SyncUpdatedAtByRecipeId = "syncUpdatedAtByRecipeId",
  LastSessionUserId = "lastSessionUserId",
  MyUserProfile = "myUserProfile",
  MyFriends = "myFriends",
  MyRecipeShares = "myRecipeShares",
  MyPublicProfileItems = "myPublicProfileItems",
  MyStats = "myStats",
  MyCapabilities = "myCapabilities",
  PersistenceRequested = "persistenceRequested",
}

export interface KVSession {
  key: KVStoreKeys.Session;
  value: SessionDTO;
}
export interface KVRecipeSearchIndex {
  key: KVStoreKeys.RecipeSearchIndex;
  value: string;
}
export interface KVRecipeSearchIndexVersion {
  key: KVStoreKeys.RecipeSearchIndexVersion;
  value: number;
}
export interface KVLastSync {
  key: KVStoreKeys.LastSync;
  value: {
    datetime: Date;
  };
}
export interface KVSyncUpdatedAtByRecipeId {
  key: KVStoreKeys.SyncUpdatedAtByRecipeId;
  value: Record<string, number>;
}
export interface KVLastSessionUserId {
  key: KVStoreKeys.LastSessionUserId;
  value: string;
}
export interface KVMyUserProfile {
  key: KVStoreKeys.MyUserProfile;
  value: Awaited<ReturnType<typeof trpc.users.getMe.query>>;
}
export interface KVMyFriends {
  key: KVStoreKeys.MyFriends;
  value: Awaited<ReturnType<typeof trpc.users.getMyFriends.query>>;
}
export interface KVMyRecipeShares {
  key: KVStoreKeys.MyRecipeShares;
  value: Awaited<ReturnType<typeof trpc.recipeShares.getRecipeShares.query>>;
}
export interface KVMyPublicProfileItems {
  key: KVStoreKeys.MyPublicProfileItems;
  value: Awaited<ReturnType<typeof trpc.users.getPublicUserProfileItems.query>>;
}
export interface KVMyStats {
  key: KVStoreKeys.MyStats;
  value: Awaited<ReturnType<typeof trpc.users.getMyStats.query>>;
}
export interface KVMyCapabilities {
  key: KVStoreKeys.MyCapabilities;
  value: Awaited<ReturnType<typeof trpc.users.getMyCapabilities.query>>;
}
export interface KVPersistenceRequested {
  key: KVStoreKeys.PersistenceRequested;
  value: boolean;
}

export type KVStoreValue = {
  [KVStoreKeys.Session]: KVSession;
  [KVStoreKeys.RecipeSearchIndex]: KVRecipeSearchIndex;
  [KVStoreKeys.RecipeSearchIndexVersion]: KVRecipeSearchIndexVersion;
  [KVStoreKeys.LastSync]: KVLastSync;
  [KVStoreKeys.SyncUpdatedAtByRecipeId]: KVSyncUpdatedAtByRecipeId;
  [KVStoreKeys.LastSessionUserId]: KVLastSessionUserId;
  [KVStoreKeys.MyUserProfile]: KVMyUserProfile;
  [KVStoreKeys.MyFriends]: KVMyFriends;
  [KVStoreKeys.MyRecipeShares]: KVMyRecipeShares;
  [KVStoreKeys.MyPublicProfileItems]: KVMyPublicProfileItems;
  [KVStoreKeys.MyStats]: KVMyStats;
  [KVStoreKeys.MyCapabilities]: KVMyCapabilities;
  [KVStoreKeys.PersistenceRequested]: KVPersistenceRequested;
};

export interface RSLocalDB extends DBSchema {
  [ObjectStoreName.Recipes]: {
    key: string;
    value: RecipeSummary;
    indexes: {
      userId: string;
    };
  };
  [ObjectStoreName.Labels]: {
    key: string;
    value: LabelSummary;
    indexes: {
      userId: string;
      title: string;
      labelGroupId: string;
    };
  };
  [ObjectStoreName.LabelGroups]: {
    key: string;
    value: LabelGroupSummary;
    indexes: {
      userId: string;
    };
  };
  [ObjectStoreName.ShoppingLists]: {
    key: string;
    value: ShoppingListSummaryWithItems;
    indexes: {
      userId: string;
    };
  };
  [ObjectStoreName.PendingShoppingListItemUpdates]: {
    key: string;
    value: ShoppingListItemSummary & {
      deleted: boolean;
    };
    indexes: {
      shoppingListId: string;
    };
  };
  [ObjectStoreName.MealPlans]: {
    key: string;
    value: MealPlanSummaryWithItems;
    indexes: {
      userId: string;
    };
  };
  [ObjectStoreName.PendingMealPlanItemUpdates]: {
    key: string;
    value: MealPlanItemSummary & {
      deleted: boolean;
    };
    indexes: {
      mealPlanId: string;
    };
  };
  [ObjectStoreName.UserProfiles]: {
    key: string;
    value: UserPublic;
  };
  [ObjectStoreName.AssistantMessages]: {
    key: string;
    value: AssistantMessageSummary;
  };
  [ObjectStoreName.Jobs]: {
    key: string;
    value: JobSummary;
  };
  [ObjectStoreName.KV]: {
    key: string;
    value: KVStoreValue[keyof KVStoreValue];
  };
}

const connect = () => {
  const migrations = [
    localDBMigration_1,
    localDBMigration_2,
    localDBMigration_3,
  ];

  const dbP = openDB<RSLocalDB>(`localDb`, migrations.length, {
    terminated: () => {
      console.error(
        "Local DB connection was terminated by the browser. Reconnecting on next use.",
      );
      Sentry.captureMessage("Local DB connection was terminated", {
        level: "warning",
      });

      if (localDbP === dbP) localDbP = undefined;
    },
    blocking: async () => {
      dbP.then((db) => {
        db.close();

        // This script can be used from a service worker, and if so we
        // want to trigger an update of the service worker to the latest
        // else reload the page.
        if (
          "registration" in self &&
          self.registration instanceof ServiceWorkerRegistration
        ) {
          // We're in a service worker
          self.registration.update().catch((e) => {
            console.error("Failed to check for service worker update", e);
          });
        } else {
          // We're in a window
          const messages = getLocalDbUpgradeMessages();
          const confirmed = confirm(messages.confirm);
          if (confirmed) self.location.reload();
          else alert(messages.notRefreshed);
        }
      });
    },
    upgrade: (db, previousVersion, newVersion) => {
      console.log(
        `Local DB upgrading from ${previousVersion} to ${newVersion}`,
      );

      try {
        let i = previousVersion;
        while (i < migrations.length) {
          migrations[i](db);
          i++;
        }
      } catch (e) {
        console.error(e);
        Sentry.captureException(e, {
          extra: {
            info: "Localdb failed to upgrade!",
          },
        });

        throw e;
      }

      console.log(`Local DB upgraded from ${previousVersion} to ${newVersion}`);
    },
  });

  return dbP;
};

let localDbP: Promise<IDBPDatabase<RSLocalDB>> | undefined = undefined;
export async function getLocalDb() {
  if (!localDbP) localDbP = connect();

  const localDb = await localDbP;
  return localDb;
}

export const getKvStoreEntry = async <T extends KVStoreKeys>(
  key: T,
): Promise<KVStoreValue[T]["value"] | undefined> => {
  const localDb = await getLocalDb();

  const result = await localDb.get(ObjectStoreName.KV, key);

  const typedResult = result as KVStoreValue[T] | undefined;

  return typedResult?.value;
};
