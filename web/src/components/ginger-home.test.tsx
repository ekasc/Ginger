import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { GingerHome } from "./ginger-home";

describe("GingerHome", () => {
  it("returns home when tapped", async () => {
    const onHome = vi.fn();
    render(<GingerHome onHome={onHome} trouble={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Ginger home" }));
    expect(onHome).toHaveBeenCalledOnce();
  });

  it("shows the static app icon at rest and the galloping sprite once troubled", () => {
    const { container, rerender } = render(<GingerHome trouble={false} />);
    // Rest = the original app icon, no gallop sprite mounted.
    expect(container.querySelector(".dog-gallop")).toBeNull();
    expect(container.querySelector("img")).toHaveAttribute("src", "/favicon.svg");
    rerender(<GingerHome trouble />);
    // Sustained trouble = the animated sprite replaces the static icon.
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".dog-gallop")).toHaveClass("dog-gallop--running");
  });

  it("rests on the muted static icon (never a frozen sprite) once the outage escalates to lost", () => {
    // Galloping = "still trying"; once the reconnect gives up (lost) the sprite is gone entirely. It is
    // replaced by the STATIC app icon, muted — not a paused gallop frame, whose full-stretch mid-stride
    // pose looked "stuck mid-run" (the exact complaint).
    const { container } = render(<GingerHome trouble lost />);
    expect(container.querySelector(".dog-gallop")).toBeNull();
    const icon = container.querySelector("img");
    expect(icon).toHaveAttribute("src", "/favicon.svg");
    expect(icon?.className).toMatch(/grayscale/);
    expect(screen.getByRole("button", { name: "Ginger home — not connected" })).toBeInTheDocument();
  });

  it("gallops while troubled but NOT yet lost", () => {
    const { container } = render(<GingerHome trouble lost={false} />);
    expect(container.querySelector(".dog-gallop")).toHaveClass("dog-gallop--running");
    expect(screen.getByRole("button", { name: "Ginger home — reconnecting" })).toBeInTheDocument();
  });

  it("shows the wordmark only when asked", () => {
    const { rerender } = render(<GingerHome trouble={false} />);
    expect(screen.queryByText("Ginger")).toBeNull();
    rerender(<GingerHome trouble={false} wordmark />);
    expect(screen.getByText("Ginger")).toBeInTheDocument();
  });
});
