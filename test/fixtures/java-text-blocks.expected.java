
class TextBlocks {
    String sql = """
        SELECT "// keep" AS url,
               "/* keep block marker */" AS marker
        -- keep // comment-like content
        escaped delimiter: \"""
        """;
    String ordinary = "https://example.test//keep"; 
    char quote = '"'; 
}
