/* remove before */
class Samples
{
    string Verbatim = @"Path: C:\temp\files; quote: ""hello""; markers: // keep /* keep */";
    string Interpolated = $"Value: {Format(new { Text = "inner // keep", Marker = "/* keep */", Nested = new[] { 1, 2 } })}; // keep literal";
    string InterpolatedVerbatim = $@"User: ""{GetUser(new { Name = @"A""B" })}"", path: C:\temp, // keep /* keep */";
    string ReversePrefix = @$"Reverse: ""quoted"", markers: // keep /* keep */";
    string Braces = $"{{literal}} {Format(/* kept inside interpolation */ new { Value = "/* marker */" })}"; // remove outside
    string Ordinary = "https://example.test//keep"; // remove
    int Value = 1; /* remove */
}
