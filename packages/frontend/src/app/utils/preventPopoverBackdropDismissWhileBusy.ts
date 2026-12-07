import { ElementRef, effect, inject } from "@angular/core";

export const preventPopoverBackdropDismissWhileBusy = (
  isBusy: () => boolean,
) => {
  const elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  effect(() => {
    const popover = elementRef.nativeElement.closest("ion-popover");
    if (!popover) return;
    popover.backdropDismiss = !isBusy();
  });
};
