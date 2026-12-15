/* remove before */
class TextBlocks {
    String sql = """
        SELECT "// keep" AS url,
               "/* keep block marker */" AS marker
        -- keep // comment-like content
        escaped delimiter: \"""
        """;
    String ordinary = "https://example.test//keep"; // remove after text block
    char quote = '"'; /* remove block */
}
