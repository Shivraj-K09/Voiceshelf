"use client";

import { useEffect, useRef, type ComponentProps } from "react";

/** A section that marks itself once it scrolls into view. Style children with `waiting:` and `seen:`. */
export function Reveal(props: ComponentProps<"section">) {
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = section.current;
    if (!element || element.dataset.seen === "true") return;
    // Without JavaScript nothing is ever hidden, because only this line hides it.
    element.dataset.seen = "false";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        element.dataset.seen = "true";
        observer.disconnect();
      },
      { rootMargin: "0px 0px -35% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <section ref={section} {...props} />;
}

/** Every open-eyed character on the page looks at the mouse. */
export function FollowingEyes() {
  useEffect(() => {
    let frame = 0;
    const eyes = () => document.querySelectorAll<SVGElement>("[data-eyes]");

    const follow = ({ clientX, clientY, pointerType }: PointerEvent) => {
      if (pointerType === "touch") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        for (const character of eyes()) {
          const { left, top, width, height, bottom } = character.getBoundingClientRect();
          if (bottom < 0 || top > innerHeight) continue;
          const x = clientX - (left + width / 2);
          const y = clientY - (top + height * 0.33);
          const distance = Math.hypot(x, y) || 1;
          const pull = Math.min(1, distance / 160) / distance;
          character.style.setProperty("--look-x", (x * pull).toFixed(2));
          character.style.setProperty("--look-y", (y * pull).toFixed(2));
        }
      });
    };
    const rest = () => {
      cancelAnimationFrame(frame);
      for (const character of eyes()) {
        character.style.removeProperty("--look-x");
        character.style.removeProperty("--look-y");
      }
    };

    addEventListener("pointermove", follow, { passive: true });
    document.documentElement.addEventListener("pointerleave", rest);
    return () => {
      rest();
      removeEventListener("pointermove", follow);
      document.documentElement.removeEventListener("pointerleave", rest);
    };
  }, []);

  return null;
}
