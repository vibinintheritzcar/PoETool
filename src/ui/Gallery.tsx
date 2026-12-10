import { useEffect, useState } from "react";
import { loadItems, type ItemData } from "../data/gameData.ts";
import { baseToItem } from "../items/baseItem.ts";
import { parseItemText } from "../items/parse.ts";
import * as samples from "../items/samples.ts";
import { ItemTooltip } from "./ItemTooltip.tsx";
import { SkillTooltip } from "./SkillTooltip.tsx";

const BASES = ["Lazuli Ring", "Rusted Cuirass", "Withered Wand", "Exalted Orb"];
const GEMS: [string, number][] = [
  ["Fireball", 10],
  ["Abiding Hex", 1],
];

/** Every tooltip kind on one page, for checking changes (#/gallery, not in the menu). */
export function Gallery() {
  const [data, setData] = useState<ItemData>();
  const [gem, setGem] = useState("Raise Zombie");
  useEffect(() => {
    loadItems().then(setData).catch(() => {});
  }, []);

  return (
    <div className="gallery">
      <h1>Tooltip gallery</h1>
      <h2>Pasted items</h2>
      <div className="gallery-grid">
        {Object.entries(samples).map(([key, text]) => (
          <ItemTooltip key={key} item={parseItemText(text)} />
        ))}
      </div>
      <h2>Base types from the game data</h2>
      <div className="gallery-grid">
        {data &&
          BASES.filter((name) => data.bases[name]).map((name) => (
            <ItemTooltip key={name} item={baseToItem(name, data.bases[name], data.classes[data.bases[name].c])} />
          ))}
      </div>
      <h2>Gems</h2>
      <label className="gallery-pick">
        Any gem:{" "}
        <input value={gem} onChange={(e) => setGem(e.target.value)} aria-label="Gem name" />
      </label>
      <div className="gallery-grid">
        {GEMS.map(([name, level]) => (
          <SkillTooltip key={name} name={name} level={level} />
        ))}
        <SkillTooltip key={gem} name={gem} level={1} />
      </div>
    </div>
  );
}
