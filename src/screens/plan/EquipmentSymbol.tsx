import React from "react";
import { Circle, G, Path } from "react-native-svg";

import { EquipmentType, equipmentInfo } from "../../modules/plan/plan.types";
import { EQUIPMENT_ICON, iconTransform } from "../../modules/plan/planShapes";

/** Ekipman işareti: kendi renginde daire içinde hedef hayvan (Svg içinde kullanılır). */
export function EquipmentSymbol({ type, x, y, r }: { type: EquipmentType; x: number; y: number; r: number }) {
  const { renk } = equipmentInfo(type);
  return (
    <G>
      <Circle cx={x} cy={y} r={r} fill={renk} />
      <G transform={iconTransform(x, y, r)}>
        {EQUIPMENT_ICON[type].map((part, i) => {
          const color = part.hole ? renk : "#fff";
          return (
            <Path
              key={i}
              d={part.d}
              transform={part.transform}
              fill={part.line ? "none" : color}
              stroke={part.line ? color : "none"}
              strokeWidth={part.line}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}
      </G>
    </G>
  );
}
