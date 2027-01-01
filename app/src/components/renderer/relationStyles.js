// How each relation is drawn, by relation name. The marker (if any) is always at the target end of
// the edge.
export const RELATIONS = {
  // Flowchart relations.
  arrow: { marker: "arrow" }, //            -->
  open: {}, //                              ---
  dotted: { marker: "arrow", dashed: true }, // -.->
  thick: { marker: "arrow", thick: true }, //   ==>
  // Class diagram relations.
  association: { marker: "arrow" }, //      -->
  inheritance: { marker: "triangle" }, //   <|--
  realization: { marker: "triangle", dashed: true }, // <|..
  composition: { marker: "diamond-filled" }, // *--
  aggregation: { marker: "diamond" }, //    o--
  dependency: { marker: "arrow", dashed: true }, // ..>
  link: {}, //                              --
  dashedLink: { dashed: true }, //          ..
  lollipop: { marker: "circle" }, //        ()--
  // Line between a note and the class it is for.
  noteLink: { dashed: true },
  // Mindmap relation, from an idea to each idea below it.
  branch: {},
  // State diagram transition.
  transition: { marker: "arrow" }, //       -->
  // C4 diagram relations.
  c4Relation: { marker: "arrow" }, //       Rel
  c4BackRelation: {}, //                    Rel_Back
};
