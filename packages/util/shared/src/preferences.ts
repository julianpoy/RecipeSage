/**
 * All supported languages by RecipeSage.
 *
 * NOTE: To add a language, you'll need to:
 * 1. Add the language json file to the frontend assets/i18n folder
 * 2. Add the language to this enum
 * 3. Add the language to the util service `defaultLocality`
 **/
export enum SupportedLanguages {
  EN_US = "en-us", // English, United States
  IT_IT = "it-it", // Italian, Italy
  DE_DE = "de-de", // German, Germany
  UK_UA = "uk-ua", // Ukrainian, Ukraine
  HE = "he", // Hebrew
  ES_ES = "es-es", // Spanish, Spain
  FR_FR = "fr-fr", // French, France
  RU_RU = "ru-ru", // Russian, Russia
  HU_HU = "hu-hu", // Hungarian, Hungary
  DA_DK = "da-dk", // Danish, Denmark
  ZH_CN = "zh-cn", // Chinese (Simplified), China
  PT_PT = "pt-pt", // Portugese, Portugal
  PT_BR = "pt-br", // Portugese, Brazil
  NL = "nl", // Dutch
  PL = "pl", // Polish
  JA = "ja", // Japanese
  LT = "lt", // Lithuanian
  EU = "eu", // Basque
  EL = "el", // Modern Greek
  FI = "fi", // Finnish
  SV = "sv", // Swedish
  RO = "ro", // Romanian
  CS = "cs", // Czech
  AR_SA = "ar-sa", // Arabic, Saudi Arabia
  HI = "hi", // Hindi
  ES_MX = "es-mx", // Spanish, Mexico
  KO = "ko", // Korean
  NB_NO = "nb-no", // Norwegian Bokmål, Norway
  TR = "tr", // Turkish
  ZH_HANT = "zh-hant", // Chinese (Traditional)
  SI = "si",
}

export enum SupportedFontSize {
  X1_0 = "1rem",
  PX14 = "14px",
  PX16 = "16px",
  PX18 = "18px",
  PX20 = "20px",
  PX22 = "22px",
  PX24 = "24px",
}

export enum AppTheme {
  Default = "default",
  Light = "light",
  Dark = "dark",
  Black = "black",
  Midnight = "midnight",
}

export enum PreferencesSync {
  Enabled = "enabled",
  Disabled = "disabled",
}

export enum MyRecipesViewTypeOptions {
  Tiles = "tiles",
  List = "list",
  Compact = "compact",
}

export enum MyRecipesSortOptions {
  TitleAsc = "title",
  CreatedAtDesc = "-createdAt",
  CreatedAtAsc = "createdAt",
  UpdatedAtDesc = "-updatedAt",
  UpdatedAtAsc = "updatedAt",
  LastMadeAtDesc = "-lastMadeAt",
  LastMadeAtAsc = "lastMadeAt",
}

export enum MyRecipesIncludeFriendsOptions {
  Yes = "yes",
  No = "no",
  Search = "search",
  Browse = "browse",
}

export enum MealPlanStartOfWeekOptions {
  Monday = "monday",
  Sunday = "sunday",
}

export enum MealPlanViewTypeOptions {
  Calendar = "calendar",
  List = "list",
}

export enum RecipeDetailsLayoutOptions {
  Automatic = "automatic",
  Stacked = "stacked",
  SideBySide = "sideBySide",
  SideBySideEqualWidth = "sideBySideEqualWidth",
  Tabs = "tabs",
}

export enum StartPageOptions {
  MyRecipes = "myRecipes",
  ManageLabels = "manageLabels",
  MealPlans = "mealPlans",
  ShoppingLists = "shoppingLists",
  LastOpenedPage = "lastOpenedPage",
}

export enum ShoppingListSortOptions {
  TitleAsc = "title",
  TitleDesc = "-title",
  CreatedAtAsc = "createdAt",
  CreatedAtDesc = "-createdAt",
}

export enum OfflineModePromptOptions {
  Ask = "ask",
  Never = "never",
}

export enum TimerSoundOptions {
  Marimba = "marimba",
  Osmium = "osmium",
  Oxygen = "oxygen",
  Carbon = "carbon",
  Nudge = "nudge",
  Rise = "rise",
  Drip = "drip",
}

export enum GlobalPreferenceKey {
  EnableSplitPane = "global.enableSplitPane",
  Language = "global.language",
  FontSize = "global.fontSize",
  Theme = "global.theme",
  PreferencesSync = "global.preferencesSync",
  StartPage = "global.startPage",
  OfflineModePrompt = "global.offlineModePrompt",
}

export enum MyRecipesPreferenceKey {
  EnableLabelIntersection = "myRecipes.enableLabelIntersection",
  ShowLabels = "myRecipes.showLabels",
  ShowLabelChips = "myRecipes.showLabelChips",
  ShowImages = "myRecipes.showImages",
  ShowSource = "myRecipes.showSource",
  ShowRecipeDescription = "myRecipes.showRecipeDescription",
  ShowRating = "myRecipes.showRating",
  ViewType = "myRecipes.viewType",
  SortBy = "myRecipes.sortBy",
  IncludeFriends = "myRecipes.includeFriends",
}

export enum RecipeDetailsPreferenceKey {
  EnableWakeLock = "recipeDetails.enableWakeLock",
  AutoExpandNutrition = "recipeDetails.autoExpandNutrition",
  Layout = "recipeDetails.layout",
}

export enum CookModePreferenceKey {
  FontSize = "cookMode.fontSize",
}

export enum TimerPreferenceKey {
  Sound = "timer.sound",
}

export enum ManageLabelsPreferenceKey {
  ShowCreatedAt = "manageLabels.showCreatedAt",
}

export enum MeasurementConverterPreferenceKey {
  EnabledUnits = "measurementConverter.enabledUnits",
}

export enum MealPlanPreferenceKey {
  ShowAddedBy = "MealPlan.showAddedBy",
  ShowAddedOn = "MealPlan.showAddedOn",
  StartOfWeek = "MealPlan.startOfWeek",
  ViewType = "MealPlan.viewType",
}

export enum ShoppingListPreferenceKey {
  SortBy = "ShoppingList.sortBy",
  ShowAddedBy = "ShoppingList.showAddedBy",
  ShowAddedOn = "ShoppingList.showAddedOn",
  ShowRecipeTitle = "ShoppingList.showRecipeTitle",
  PreferDelete = "ShoppingList.preferDelete",
  GroupSimilar = "ShoppingList.groupSimilar",
  GroupCategories = "ShoppingList.groupCategories",
  IgnoreItemTitles = "ShoppingList.ignoreItemTitles",
}

export interface AppPreferenceTypes {
  preferencesVersion: number;

  [GlobalPreferenceKey.EnableSplitPane]: boolean;
  [GlobalPreferenceKey.Language]: null | SupportedLanguages;
  [GlobalPreferenceKey.FontSize]: SupportedFontSize;
  [GlobalPreferenceKey.Theme]: AppTheme;
  [GlobalPreferenceKey.PreferencesSync]: PreferencesSync;
  [GlobalPreferenceKey.StartPage]: StartPageOptions;
  [GlobalPreferenceKey.OfflineModePrompt]: OfflineModePromptOptions;

  [MyRecipesPreferenceKey.EnableLabelIntersection]: boolean;
  [MyRecipesPreferenceKey.ShowLabels]: boolean;
  [MyRecipesPreferenceKey.ShowLabelChips]: boolean;
  [MyRecipesPreferenceKey.ShowImages]: boolean;
  [MyRecipesPreferenceKey.ShowSource]: boolean;
  [MyRecipesPreferenceKey.ShowRecipeDescription]: boolean;
  [MyRecipesPreferenceKey.ShowRating]: boolean;
  [MyRecipesPreferenceKey.ViewType]: MyRecipesViewTypeOptions;
  [MyRecipesPreferenceKey.SortBy]: MyRecipesSortOptions;
  [MyRecipesPreferenceKey.IncludeFriends]: MyRecipesIncludeFriendsOptions;

  [RecipeDetailsPreferenceKey.EnableWakeLock]: boolean;
  [RecipeDetailsPreferenceKey.AutoExpandNutrition]: boolean;
  [RecipeDetailsPreferenceKey.Layout]: RecipeDetailsLayoutOptions;

  [CookModePreferenceKey.FontSize]: SupportedFontSize;

  [TimerPreferenceKey.Sound]: TimerSoundOptions;

  [ManageLabelsPreferenceKey.ShowCreatedAt]: boolean;

  [MeasurementConverterPreferenceKey.EnabledUnits]: string[];

  [MealPlanPreferenceKey.ShowAddedBy]: boolean;
  [MealPlanPreferenceKey.ShowAddedOn]: boolean;
  [MealPlanPreferenceKey.StartOfWeek]: MealPlanStartOfWeekOptions;
  [MealPlanPreferenceKey.ViewType]: MealPlanViewTypeOptions;

  [ShoppingListPreferenceKey.SortBy]: ShoppingListSortOptions;
  [ShoppingListPreferenceKey.ShowAddedBy]: boolean;
  [ShoppingListPreferenceKey.ShowAddedOn]: boolean;
  [ShoppingListPreferenceKey.ShowRecipeTitle]: boolean;
  [ShoppingListPreferenceKey.PreferDelete]: boolean;
  [ShoppingListPreferenceKey.GroupSimilar]: boolean;
  [ShoppingListPreferenceKey.GroupCategories]: boolean;
  [ShoppingListPreferenceKey.IgnoreItemTitles]: string;
}
