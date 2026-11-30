const output = document.getElementById("simas-output");
const input = document.getElementById("simas-input");
const operations = new Map();

function splitOutsideQuotes(input) { // fuck regex, google gemini is doing this shit cause i cannOT be bothered to write monstrosities like this 😭✌️
  const sentinel = '\u0000';
  const normalised = input.replace(/"(?:\\[\s\S]|[^"\\])*"|;/g, (match) =>
    match === ';' ? sentinel : match
  );
  return normalised.split(sentinel);
}

function splitWhitespaceOutsideQuotes(input) { // again, google gemini, thank you for making my life easier. regex just looks like hell
  const sentinel = '\u0000';
  const normalised = input
    .trim()
    .replace(/"((?:\\[\s\S]|[^"\\])*)"|\s+/g, (match, inner) =>
      inner !== undefined ? inner : sentinel
    );
  return normalised ? normalised.split(sentinel) : [];
}

function parser(inputStr) { // back to human written code because i know how to take it from here 
    const lines = splitOutsideQuotes(inputStr);

    if (lines[lines.length - 1] !== "") {
        log("Code MUST be terminated in a semicolon.");
        return null;
    }

    lines.pop(); // remove empty element at end

    const instructions = [];
    lines.forEach((instruction) => {
        instructions.push(splitWhitespaceOutsideQuotes(instruction));
    });
    return instructions;
}

function log(string) {
    output.innerText += string + "\n";
}

function runDemo() {
    console.log(parser(document.getElementById("code-editor").value));
}

function registerOps() {
    
}