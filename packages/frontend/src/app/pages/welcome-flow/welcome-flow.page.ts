import {
  Component,
  inject,
  ChangeDetectionStrategy,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  NgZone,
} from "@angular/core";
import {
  IonHeader,
  IonToolbar,
  IonButtons,
  IonMenuButton,
  IonContent,
  IonIcon,
  IonRippleEffect,
  IonSpinner,
  NavController,
} from "@ionic/angular";
import { addIcons } from "ionicons";
import {
  restaurantOutline,
  downloadOutline,
  createOutline,
  arrowForwardOutline,
} from "ionicons/icons";

import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { RouteMap } from "../../services/util.service";
import { ServerActionsService } from "../../services/server-actions.service";
import { LoadingService } from "../../services/loading.service";
import { SystemBarsStyleService } from "../../services/system-bars-style.service";

@Component({
  standalone: true,
  selector: "page-welcome-flow",
  templateUrl: "welcome-flow.page.html",
  styleUrls: ["welcome-flow.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonMenuButton,
    IonContent,
    IonIcon,
    IonRippleEffect,
    IonSpinner,
  ],
})
export class WelcomeFlowPage implements AfterViewInit, OnDestroy {
  private navCtrl = inject(NavController);
  private ngZone = inject(NgZone);
  private serverActionsService = inject(ServerActionsService);
  private loadingService = inject(LoadingService);
  private systemBarsStyleService = inject(SystemBarsStyleService);

  @ViewChild("header", { read: ElementRef, static: true })
  private header?: ElementRef<HTMLElement>;
  @ViewChild("hero", { static: true }) private hero?: ElementRef<HTMLElement>;

  private headerResizeObserver?: ResizeObserver;
  private heroIntersectionObserver?: IntersectionObserver;

  creating = false;
  headerSolid = false;

  constructor() {
    addIcons({
      restaurantOutline,
      downloadOutline,
      createOutline,
      arrowForwardOutline,
    });
  }

  ngAfterViewInit() {
    if (!this.header) return;

    this.headerResizeObserver = new ResizeObserver(() => {
      this.observeHero();
    });
    this.headerResizeObserver.observe(this.header.nativeElement);
  }

  ngOnDestroy() {
    this.headerResizeObserver?.disconnect();
    this.heroIntersectionObserver?.disconnect();
  }

  private observeHero() {
    if (!this.header || !this.hero) return;

    this.heroIntersectionObserver?.disconnect();
    const headerBottom = Math.ceil(
      this.header.nativeElement.getBoundingClientRect().bottom,
    );
    this.heroIntersectionObserver = new IntersectionObserver(
      ([entry]) => {
        this.ngZone.run(() => {
          this.headerSolid =
            !!entry.rootBounds &&
            entry.boundingClientRect.bottom <= entry.rootBounds.top;
        });
        this.systemBarsStyleService.scheduleUpdate();
      },
      { rootMargin: `-${headerBottom}px 0px 0px 0px` },
    );
    this.heroIntersectionObserver.observe(this.hero.nativeElement);
  }

  startBlank() {
    if (this.creating) return;
    this.navCtrl.navigateRoot(RouteMap.HomePage.getPath("main"));
  }

  async addExampleRecipes() {
    if (this.creating) return;
    this.creating = true;
    const loading = this.loadingService.start();

    const response =
      await this.serverActionsService.recipes.createExampleRecipes();

    loading.dismiss();
    this.creating = false;

    if (!response) return;

    this.navCtrl.navigateRoot(RouteMap.HomePage.getPath("main"));
  }

  goToImport() {
    if (this.creating) return;
    this.navCtrl.navigateRoot(RouteMap.ImportPage.getPath());
  }
}
