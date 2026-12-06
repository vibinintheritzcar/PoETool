import { useEffect, useRef, useState } from "react";
import { href } from "../app/router.ts";
import { useJourney } from "../state/journey.tsx";

const TOPICS = [
  {
    title: "Open your character",
    text: "Copy your character’s Path of Building code from poe.ninja or Path of Building. Paste it in POETool to open the build.",
  },
  {
    title: "Pick your next upgrade",
    text: "Start with the first finding on your plan. Open other upgrades to change goals or compare a guide.",
  },
  {
    title: "Make the change and check it",
    text: "Apply the upgrade in the game or test it in Path of Building. Paste a fresh code to see what improved.",
  },
];

export function Walkthrough({ onClose }: { onClose(): void }) {
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const j = useJourney();
  const topic = TOPICS[index]!;
  useEffect(() => heading.current?.focus(), [index]);

  return (
    <section
      className="plate walkthrough"
      aria-labelledby="walkthrough-title"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div>
        <p className="hint">
          Quick walkthrough · {index + 1} of {TOPICS.length}
        </p>
        <h2 id="walkthrough-title" ref={heading} tabIndex={-1}>
          {topic.title}
        </h2>
        <p>{topic.text}</p>
      </div>
      <div className="openbox-actions">
        {index === 0 && (
          <a className="btn btn-small" href={href("start", { guide: "1" })}>
            Get my code
          </a>
        )}
        {index === 1 &&
          (j.character ? (
            <a className="btn btn-small" href={href("plan")}>
              Open my plan
            </a>
          ) : (
            <a className="btn btn-small" href="?practice=1#/plan" target="_blank" rel="noopener noreferrer">
              Try the example
            </a>
          ))}
        {index === 2 && j.character && (
          <a className="btn btn-small" href={href("profiles", { refresh: "1" })}>
            Refresh my character
          </a>
        )}
        {index > 0 && (
          <button className="btn btn-quiet" onClick={() => setIndex(index - 1)}>
            Back
          </button>
        )}
        <button className="btn btn-primary" onClick={() => (index + 1 === TOPICS.length ? onClose() : setIndex(index + 1))}>
          {index + 1 === TOPICS.length ? "Finish" : "Next"}
        </button>
        <button className="btn btn-quiet" onClick={onClose}>
          Skip
        </button>
      </div>
    </section>
  );
}
