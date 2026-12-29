import "@testing-library/jest-dom/vitest";

// jsdom has no modal dialogs; showing and closing are all the tests rely on.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};
