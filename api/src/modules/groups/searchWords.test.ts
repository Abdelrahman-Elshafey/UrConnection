import { describe, expect, it } from "vitest";
import { MAX_SEARCH_WORDS, searchWords } from "./groups.repository";

describe("searchWords", () => {
  it("splits on any whitespace and drops empty parts", () => {
    expect(searchWords("  math\tcairo \n club ")).toEqual(["math", "cairo", "club"]);
    expect(searchWords("   ")).toEqual([]);
  });

  it("drops repeated words, whatever their case", () => {
    expect(searchWords("Math math MATH cairo")).toEqual(["math", "cairo"]);
  });

  it(`keeps at most ${MAX_SEARCH_WORDS} words`, () => {
    expect(searchWords("a b c d e f g h i j")).toHaveLength(MAX_SEARCH_WORDS);
  });
});
