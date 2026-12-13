import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import { ModalController } from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import dayjs from "dayjs";

import type { RecipeSummary } from "@recipesage/prisma";
import {
  UtilService,
  RecipeTemplateModifiers,
} from "../../../services/util.service";
import type { UnitSystem } from "../../../modals/scale-recipe/scale-recipe.component";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import {
  PrintTokenService,
  type PrintableResource,
} from "../../../services/print-token.service";
import { RecipePreviewComponent } from "../../../components/recipe-preview/recipe-preview.component";
import { NullStateComponent } from "../../../components/null-state/null-state.component";
import { createBusyState } from "../../../utils/createBusyState";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonContent,
  IonFooter,
  IonLabel,
  IonSpinner,
} from "@ionic/angular";
import { closeOutline, printOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

export interface PrintOption {
  modifiers: RecipeTemplateModifiers;
  description: string;
  orientation: string;
  url: string;
}

@Component({
  standalone: true,
  selector: "page-print-recipe-modal",
  templateUrl: "print-recipe-modal.page.html",
  styleUrls: ["print-recipe-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    RecipePreviewComponent,
    NullStateComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonFooter,
    IonLabel,
    IonSpinner,
  ],
})
export class PrintRecipeModalPage {
  constructor() {
    addIcons({ closeOutline, printOutline });
  }

  private translate = inject(TranslateService);
  private modalCtrl = inject(ModalController);
  private utilService = inject(UtilService);
  private printTokenService = inject(PrintTokenService);

  @Input({
    required: true,
  })
  recipe!: RecipeSummary;
  @Input({
    required: true,
  })
  scale!: string;
  @Input()
  unitSystem: UnitSystem = "original";

  selectedTemplate = -1;
  templates: PrintOption[] = [];
  loading = true;
  loadingPrintToken = createBusyState();

  get printableResource(): PrintableResource {
    return {
      resourceType: "RECIPE",
      resourceId: this.recipe.id,
    };
  }

  async ionViewWillEnter() {
    const printToken = this.utilService.isLoggedIn()
      ? await this.printTokenService.fetchPrintToken(this.printableResource, {
          "*": () => {},
        })
      : undefined;

    const standard = await this.translate
      .get("pages.printRecipeModal.template.standard")
      .toPromise();
    const standardNoImg = await this.translate
      .get("pages.printRecipeModal.template.standardNoImg")
      .toPromise();
    const fullPageIngrCols = await this.translate
      .get("pages.printRecipeModal.template.fullPageIngrCols")
      .toPromise();
    const fullPageIngrColsNoImg = await this.translate
      .get("pages.printRecipeModal.template.fullPageIngrColsNoImg")
      .toPromise();
    const halfSheetCols = await this.translate
      .get("pages.printRecipeModal.template.halfSheetCols")
      .toPromise();
    const halfSheetCompactNoCols = await this.translate
      .get("pages.printRecipeModal.template.halfSheetCompactNoCols")
      .toPromise();

    this.templates = [
      {
        modifiers: {
          titleImage: true,
          printPreview: true,
        },
        description: standard,
        orientation: "portrait",
        url: "",
      },
      // {
      //   name: 'halfsheet',
      //   modifiers: '',
      //   description: 'Half Sheet',
      //   orientation: 'landscape'
      // },
      {
        modifiers: {
          printPreview: true,
        },
        description: standardNoImg,
        orientation: "portrait",
        url: "",
      },
      {
        modifiers: {
          titleImage: true,
          verticalInstrIng: true,
          twocolIngr: true,
          printPreview: true,
        },
        description: fullPageIngrCols,
        orientation: "portrait",
        url: "",
      },
      {
        modifiers: {
          verticalInstrIng: true,
          twocolIngr: true,
          printPreview: true,
        },
        description: fullPageIngrColsNoImg,
        orientation: "portrait",
        url: "",
      },
      // {
      //   name: 'halfsheet',
      //   modifiers: 'noimage',
      //   description: 'Half Sheet',
      //   orientation: 'landscape'
      // },
      // {
      //   name: 'halfsheet',
      //   modifiers: 'columns',
      //   description: 'Half Sheet, Columns',
      //   orientation: 'landscape'
      // },
      {
        modifiers: {
          halfsheet: true,
          printPreview: true,
        },
        description: halfSheetCols,
        orientation: "landscape",
        url: "",
      },
      {
        modifiers: {
          halfsheet: true,
          verticalInstrIng: true,
          printPreview: true,
        },
        description: halfSheetCompactNoCols,
        orientation: "landscape",
        url: "",
      },
    ];

    for (const template of this.templates) {
      template.modifiers.scale = this.scale;
      template.modifiers.unitSystem = this.unitSystem;
      template.modifiers.showLastMade = true;
      template.modifiers.hideLinkedRecipes = true;
      template.modifiers.preferredLanguage =
        this.utilService.getCurrentLocale();
      template.modifiers.today = dayjs().format("YYYY-MM-DD");
      template.url = this.utilService.generateRecipeTemplateURL(
        this.recipe.id,
        template.modifiers,
      );
      if (printToken) template.url += `&printToken=${printToken}`;
    }

    this.loading = false;
  }

  async print() {
    let printToken: string | undefined;
    if (this.utilService.isLoggedIn()) {
      printToken = this.printTokenService.getValidPrintToken(
        this.printableResource,
      );
      if (!printToken) {
        printToken = await this.loadingPrintToken.run(() =>
          this.printTokenService.fetchPrintToken(this.printableResource, {
            "*": () => {},
          }),
        );
      }
    }

    const template = this.templates[this.selectedTemplate];
    let printUrl = this.utilService.generateRecipeTemplateURL(this.recipe.id, {
      ...template.modifiers,
      print: true,
    });
    if (printToken) printUrl += `&printToken=${printToken}`;
    window.open(printUrl, "_blank", 'rel="noopener"');
    this.modalCtrl.dismiss();
  }

  cancel() {
    this.modalCtrl.dismiss();
  }
}
