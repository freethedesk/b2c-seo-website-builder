interface StructuredDataScriptProps {
  structuredData?: object | readonly object[] | null;
}

/**
 * Flattened here: a list placed unspread in a page's list nests an array, which Google reads as an "invalid top level
 * element", dropping every node in it. The type can't catch it (`object` absorbs `object[]`).
 */
function toNodes(structuredData: object | readonly object[]): object[] {
  return [structuredData].flat(Infinity).filter(Boolean) as object[];
}

/** Escapes `<` as `\u003c` so `</script>` in text can't close the tag. It needs two backslashes; one is a no-op. */
function toJsonLd(nodes: object[]): string {
  return JSON.stringify(nodes.length === 1 ? nodes[0] : nodes).replace(/</g, '\\u003c');
}

const StructuredDataScript = ({ structuredData }: StructuredDataScriptProps) => {
  const nodes = structuredData ? toNodes(structuredData) : [];
  if (nodes.length === 0) return null;

  return (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(nodes) }} />
  );
};

export default StructuredDataScript;
