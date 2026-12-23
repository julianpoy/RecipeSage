import { inject } from "@angular/core";
import { Router, Routes } from "@angular/router";
import { Capacitor } from "@capacitor/core";
import { GlobalPreferenceKey, StartPageOptions } from "@recipesage/util/shared";

import { IS_DESKTOP } from "../environments/environment";
import { getIsElectron } from "./utils/electron";
import { AuthType, RouteMap, UtilService } from "./services/util.service";
import { PreferencesService } from "./services/preferences.service";
import { LastRouteService } from "./services/last-route.service";
import { UnsavedChangesGuardService } from "./services/unsaved-changes-guard.service";

export const appRoutes: Routes = [
  {
    path: "",
    pathMatch: "full",
    redirectTo: () => {
      if (!inject(UtilService).isLoggedIn()) {
        if (Capacitor.isNativePlatform() || IS_DESKTOP || getIsElectron()) {
          return RouteMap.GetStartedPage.getPath();
        }
        return RouteMap.AuthPage.getPath(AuthType.Register);
      }

      const startPage =
        inject(PreferencesService).preferences[GlobalPreferenceKey.StartPage];
      switch (startPage) {
        case StartPageOptions.LastOpenedPage: {
          const lastRoute = inject(LastRouteService).get();
          if (lastRoute) return inject(Router).parseUrl(lastRoute);
          return RouteMap.HomePage.getPath("main");
        }
        case StartPageOptions.ManageLabels:
          return RouteMap.LabelsPage.getPath();
        case StartPageOptions.MealPlans:
          return RouteMap.MealPlansPage.getPath();
        case StartPageOptions.ShoppingLists:
          return RouteMap.ShoppingListsPage.getPath();
        case StartPageOptions.MyRecipes:
        default:
          return RouteMap.HomePage.getPath("main");
      }
    },
  },
  {
    path: RouteMap.HomePage.path,
    loadComponent: () =>
      import("./pages/home/home.page").then((m) => m.HomePage),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.home.tabTitle",
  },
  {
    path: RouteMap.LabelsPage.path,
    loadComponent: () =>
      import("./pages/labels-pages/labels/labels.page").then(
        (m) => m.LabelsPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.labels.tabTitle",
  },
  {
    path: RouteMap.AboutPage.path,
    loadComponent: () =>
      import("./pages/info-components/about/about.page").then(
        (m) => m.AboutPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.about.tabTitle",
  },
  {
    path: RouteMap.DownloadAndInstallPage.path,
    loadComponent: () =>
      import("./pages/info-components/download-and-install/download-and-install.page").then(
        (m) => m.DownloadAndInstallPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.downloadAndInstall.tabTitle",
  },
  {
    path: RouteMap.AboutDetailsPage.path,
    loadComponent: () =>
      import("./pages/info-components/about-details/about-details.page").then(
        (m) => m.AboutDetailsPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.aboutDetails.tabTitle",
  },
  {
    path: RouteMap.ContactPage.path,
    loadComponent: () =>
      import("./pages/info-components/contact/contact.page").then(
        (m) => m.ContactPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.contact.tabTitle",
  },
  {
    path: RouteMap.LegalPage.path,
    loadComponent: () =>
      import("./pages/info-components/legal/legal.page").then(
        (m) => m.LegalPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.legal.tabTitle",
  },
  {
    path: RouteMap.ContributePage.path,
    loadComponent: () =>
      import("./pages/info-components/contribute/contribute.page").then(
        (m) => m.ContributePage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.contribute.tabTitle",
  },
  {
    path: RouteMap.ContributeCancelPage.path,
    loadComponent: () =>
      import("./pages/info-components/contribute-cancel/contribute-cancel.page").then(
        (m) => m.ContributeCancelPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.contributeCancel.tabTitle",
  },
  {
    path: RouteMap.ContributeThankYouPage.path,
    loadComponent: () =>
      import("./pages/info-components/contribute-thankyou/contribute-thankyou.page").then(
        (m) => m.ContributeThankYouPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.contributeThankYou.tabTitle",
  },
  {
    path: "auth/extension",
    loadComponent: () =>
      import("./pages/auth/extension-auth/extension-auth.page").then(
        (m) => m.ExtensionAuthPage,
      ),
    title: "pages.extensionAuth.title",
  },
  {
    path: RouteMap.OAuthAuthorizePage.path,
    loadComponent: () =>
      import("./pages/auth/oauth-authorize/oauth-authorize.page").then(
        (m) => m.OAuthAuthorizePage,
      ),
    title: "pages.oauthAuthorize.tabTitle",
  },
  {
    path: RouteMap.OAuthErrorPage.path,
    loadComponent: () =>
      import("./pages/auth/oauth-authorize/oauth-authorize.page").then(
        (m) => m.OAuthAuthorizePage,
      ),
    title: "pages.oauthAuthorize.tabTitle",
    data: { isOAuthError: true },
  },
  {
    path: RouteMap.GetStartedPage.path,
    loadComponent: () =>
      import("./pages/get-started/get-started.page").then(
        (m) => m.GetStartedPage,
      ),
    title: "pages.getStarted.tabTitle",
  },
  {
    path: RouteMap.WelcomeFlowPage.path,
    loadComponent: () =>
      import("./pages/welcome-flow/welcome-flow.page").then(
        (m) => m.WelcomeFlowPage,
      ),
    title: "pages.welcomeFlow.tabTitle",
  },
  {
    path: RouteMap.AuthPage.path,
    loadComponent: () =>
      import("./pages/auth/auth.page").then((m) => m.AuthPage),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.auth.tabTitle",
  },
  {
    path: RouteMap.ForgotPasswordPage.path,
    loadComponent: () =>
      import("./pages/auth/forgot-password/forgot-password.page").then(
        (m) => m.ForgotPasswordPage,
      ),
    title: "pages.forgotPassword.tabTitle",
  },
  {
    path: RouteMap.ResetPasswordPage.path,
    loadComponent: () =>
      import("./pages/auth/reset-password/reset-password.page").then(
        (m) => m.ResetPasswordPage,
      ),
    title: "pages.resetPassword.tabTitle",
  },
  {
    path: RouteMap.MealPlansPage.path,
    loadComponent: () =>
      import("./pages/meal-plan-components/meal-plans/meal-plans.page").then(
        (m) => m.MealPlansPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.mealPlans.tabTitle",
  },
  {
    path: RouteMap.MealPlanPage.path,
    loadComponent: () =>
      import("./pages/meal-plan-components/meal-plan/meal-plan.page").then(
        (m) => m.MealPlanPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.mealPlan.tabTitle",
  },
  {
    path: RouteMap.AssistantPage.path,
    loadComponent: () =>
      import("./pages/messaging-components/assistant/assistant.page").then(
        (m) => m.AssistantPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.assistant.tabTitle",
  },
  {
    path: RouteMap.MessagesPage.path,
    loadComponent: () =>
      import("./pages/messaging-components/messages/messages.page").then(
        (m) => m.MessagesPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.messages.tabTitle",
  },
  {
    path: RouteMap.MessageThreadPage.path,
    loadComponent: () =>
      import("./pages/messaging-components/message-thread/message-thread.page").then(
        (m) => m.MessageThreadPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.messageThread.tabTitle",
  },
  {
    path: RouteMap.EditRecipePage.path,
    loadComponent: () =>
      import("./pages/recipe-components/edit-recipe/edit-recipe.page").then(
        (m) => m.EditRecipePage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.editRecipe.tabTitle",
  },
  {
    path: RouteMap.RecipePage.path,
    loadComponent: () =>
      import("./pages/recipe-components/recipe/recipe.page").then(
        (m) => m.RecipePage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.recipeDetails.tabTitle",
  },
  {
    path: RouteMap.RecipePageCook.path,
    loadComponent: () =>
      import("./pages/recipe-components/cook/cook.page").then(
        (m) => m.CookPage,
      ),
    title: "pages.cook.tabTitle",
  },
  {
    path: RouteMap.RecipeVersionsPage.path,
    loadComponent: () =>
      import("./pages/recipe-components/recipe-versions/recipe-versions.page").then(
        (m) => m.RecipeVersionsPage,
      ),
    title: "pages.recipeVersions.tabTitle",
  },
  {
    path: RouteMap.RecipeVersionPage.path,
    loadComponent: () =>
      import("./pages/recipe-components/recipe-version/recipe-version.page").then(
        (m) => m.RecipeVersionPage,
      ),
    title: "pages.recipeVersion.tabTitle",
  },
  {
    path: RouteMap.DiscoverPage.path,
    loadComponent: () =>
      import("./pages/discover-components/discover/discover.page").then(
        (m) => m.DiscoverPage,
      ),
    title: "pages.discover.tabTitle",
  },
  {
    path: RouteMap.PublishDiscoverRecipePage.path,
    loadComponent: () =>
      import("./pages/discover-components/publish-discover-recipe/publish-discover-recipe.page").then(
        (m) => m.PublishDiscoverRecipePage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.publishDiscoverRecipe.tabTitle",
  },
  {
    path: RouteMap.EditDiscoverRecipePage.path,
    loadComponent: () =>
      import("./pages/discover-components/publish-discover-recipe/publish-discover-recipe.page").then(
        (m) => m.PublishDiscoverRecipePage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.publishDiscoverRecipe.tabTitle",
  },
  {
    path: RouteMap.DiscoverRecipePageCook.path,
    loadComponent: () =>
      import("./pages/recipe-components/cook/cook.page").then(
        (m) => m.CookPage,
      ),
    data: { isDiscover: true },
    title: "pages.cook.tabTitle",
  },
  {
    path: RouteMap.DiscoverRecipePage.path,
    loadComponent: () =>
      import("./pages/discover-components/discover-recipe/discover-recipe.page").then(
        (m) => m.DiscoverRecipePage,
      ),
    title: "pages.discoverRecipe.tabTitle",
  },
  {
    path: RouteMap.SettingsPage.path,
    loadComponent: () =>
      import("./pages/settings-components/settings/settings.page").then(
        (m) => m.SettingsPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.settings.tabTitle",
  },
  {
    path: RouteMap.AccountPage.path,
    loadComponent: () =>
      import("./pages/settings-components/account/account.page").then(
        (m) => m.AccountPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.account.tabTitle",
  },
  {
    path: RouteMap.PeoplePage.path,
    loadComponent: () =>
      import("./pages/social/people/people.page").then((m) => m.PeoplePage),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.people.tabTitle",
  },
  {
    path: RouteMap.MyProfilePage.path,
    loadComponent: () =>
      import("./pages/social/my-profile/my-profile.page").then(
        (m) => m.MyProfilePage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.myProfile.tabTitle",
  },
  {
    path: RouteMap.SharingPage.path,
    loadComponent: () =>
      import("./pages/social/sharing/sharing.page").then((m) => m.SharingPage),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.sharing.tabTitle",
  },
  {
    path: RouteMap.BlockedUsersPage.path,
    loadComponent: () =>
      import("./pages/social/blocked-users/blocked-users.page").then(
        (m) => m.BlockedUsersPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.blockedUsers.tabTitle",
  },
  {
    path: RouteMap.ProfilePage.path,
    loadComponent: () =>
      import("./pages/social/profile/profile.page").then((m) => m.ProfilePage),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.profile.tabTitle",
  },
  {
    path: RouteMap.ExportPage.path,
    loadComponent: () =>
      import("./pages/settings-components/export/export.page").then(
        (m) => m.ExportPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.export.tabTitle",
  },
  {
    path: RouteMap.JobsPage.path,
    loadComponent: () =>
      import("./pages/settings-components/jobs/jobs.page").then(
        (m) => m.JobsPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.jobs.tabTitle",
  },
  {
    path: RouteMap.ConnectedAppsPage.path,
    loadComponent: () =>
      import("./pages/settings-components/connected-apps/connected-apps.page").then(
        (m) => m.ConnectedAppsPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.connectedApps.tabTitle",
  },
  {
    path: RouteMap.ServerSettingsPage.path,
    loadComponent: () =>
      import("./pages/settings-components/server-settings/server-settings.page").then(
        (m) => m.ServerSettingsPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.serverSettings.tabTitle",
  },
  {
    path: RouteMap.ToolsPage.path,
    loadComponent: () =>
      import("./pages/tools/tools.page").then((m) => m.ToolsPage),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.tools.tabTitle",
  },
  {
    path: RouteMap.MorePage.path,
    loadComponent: () =>
      import("./pages/more/more.page").then((m) => m.MorePage),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.more.tabTitle",
  },
  {
    path: RouteMap.CookbookGeneratorPage.path,
    loadComponent: () =>
      import("./pages/tools/cookbook-generator/cookbook-generator.page").then(
        (m) => m.CookbookGeneratorPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.cookbook.tabTitle",
  },
  {
    path: RouteMap.NutritionCalculatorPage.path,
    loadComponent: () =>
      import("./pages/tools/nutrition-calculator/nutrition-calculator.page").then(
        (m) => m.NutritionCalculatorPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.nutritionCalculator.tabTitle",
  },
  {
    path: RouteMap.MeasurementConverterPage.path,
    loadComponent: () =>
      import("./pages/tools/measurement-converter/measurement-converter.page").then(
        (m) => m.MeasurementConverterPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.measurementConverter.tabTitle",
  },
  {
    path: RouteMap.CookingTemperaturesPage.path,
    loadComponent: () =>
      import("./pages/tools/cooking-temperatures/cooking-temperatures.page").then(
        (m) => m.CookingTemperaturesPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.cookingTemperatures.tabTitle",
  },
  {
    path: RouteMap.PanBakewareConverterPage.path,
    loadComponent: () =>
      import("./pages/tools/pan-bakeware-converter/pan-bakeware-converter.page").then(
        (m) => m.PanBakewareConverterPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.panBakewareConverter.tabTitle",
  },
  {
    path: RouteMap.SearchByIngredientsPage.path,
    loadComponent: () =>
      import("./pages/tools/search-by-ingredients/search-by-ingredients.page").then(
        (m) => m.SearchByIngredientsPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.searchByIngredients.tabTitle",
  },
  {
    path: RouteMap.ImportPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import/import.page").then(
        (m) => m.ImportPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.import.tabTitle",
  },
  {
    path: RouteMap.ImportLivingcookbookPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-livingcookbook/import-livingcookbook.page").then(
        (m) => m.ImportLivingcookbookPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importLivingCookbook.tabTitle",
  },
  {
    path: RouteMap.ImportPaprikaPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-paprika/import-paprika.page").then(
        (m) => m.ImportPaprikaPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importPaprika.tabTitle",
  },
  {
    path: RouteMap.ImportMelaPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-mela/import-mela.page").then(
        (m) => m.ImportMelaPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importMela.tabTitle",
  },
  {
    path: RouteMap.ImportCroutonPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-crouton/import-crouton.page").then(
        (m) => m.ImportCroutonPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importCrouton.tabTitle",
  },
  {
    path: RouteMap.ImportCookbookManagerComPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-cookbookmanagercom/import-cookbookmanagercom.page").then(
        (m) => m.ImportCookbookManagerComPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importCookbookManagerCom.tabTitle",
  },
  {
    path: RouteMap.ImportFlavorishPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-flavorish/import-flavorish.page").then(
        (m) => m.ImportFlavorishPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importFlavorish.tabTitle",
  },
  {
    path: RouteMap.ImportJSONLDPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-json-ld/import-json-ld.page").then(
        (m) => m.ImportJSONLDPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importJsonLD.tabTitle",
  },
  {
    path: RouteMap.ImportCookmatePage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-cookmate/import-cookmate.page").then(
        (m) => m.ImportCookmatePage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importCookmate.tabTitle",
  },
  {
    path: RouteMap.ImportCopymethatPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-copymethat/import-copymethat.page").then(
        (m) => m.ImportCopymethatPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importCopymethat.tabTitle",
  },
  {
    path: RouteMap.ImportRecipeKeeperPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-recipekeeper/import-recipekeeper.page").then(
        (m) => m.ImportRecipeKeeperPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importRecipeKeeper.tabTitle",
  },
  {
    path: RouteMap.ImportPepperplatePage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-pepperplate/import-pepperplate.page").then(
        (m) => m.ImportPepperplatePage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importPepperplate.tabTitle",
  },
  {
    path: RouteMap.ImportTextfilesPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-textfiles/import-textfiles.page").then(
        (m) => m.ImportTextfilesPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importTextfiles.tabTitle",
  },
  {
    path: RouteMap.ImportEnexPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-enex/import-enex.page").then(
        (m) => m.ImportEnexPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importEnex.tabTitle",
  },
  {
    path: RouteMap.ImportUrlsPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-urls/import-urls.page").then(
        (m) => m.ImportUrlsPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importUrls.tabTitle",
  },
  {
    path: RouteMap.ImportCSVPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-csv/import-csv.page").then(
        (m) => m.ImportCSVPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importCSV.tabTitle",
  },
  {
    path: RouteMap.ImportPDFsPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-pdfs/import-pdfs.page").then(
        (m) => m.ImportPDFsPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importPDFs.tabTitle",
  },
  {
    path: RouteMap.ImportImagesPage.path,
    loadComponent: () =>
      import("./pages/settings-components/import-images/import-images.page").then(
        (m) => m.ImportImagesPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.importImages.tabTitle",
  },
  {
    path: RouteMap.ShoppingListsPage.path,
    loadComponent: () =>
      import("./pages/shopping-list-components/shopping-lists/shopping-lists.page").then(
        (m) => m.ShoppingListsPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.shoppingLists.tabTitle",
  },
  {
    path: RouteMap.ShoppingListPage.path,
    loadComponent: () =>
      import("./pages/shopping-list-components/shopping-list/shopping-list.page").then(
        (m) => m.ShoppingListPage,
      ),
    canDeactivate: [UnsavedChangesGuardService],
    title: "pages.shoppingList.tabTitle",
  },
  // Legacy redirects
  { path: "about-details", redirectTo: "/about/details", pathMatch: "full" },
  { path: "login", redirectTo: "/auth/login", pathMatch: "full" },
  { path: "edit-recipe", redirectTo: "/", pathMatch: "full" },
  // Catchall
  {
    path: "**",
    loadComponent: () =>
      import("./pages/error-pages/not-found/not-found.page").then(
        (m) => m.NotFoundPage,
      ),
  },
];
