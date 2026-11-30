"use strict";

const output = document.getElementById("simas-output");
const input = document.getElementById("simas-input");
const operations = new Map();
const types = new Set();
const blockTypes = new Set();
let inputBuffer = null;
let inputPromise = null; // a resolver for a promise
let runtimeState = null;

function setInput() {
    inputBuffer = input.value;
    if (inputPromise) inputPromise(); // resolve the promise that's waiting
}

function getInput() {
    const input = inputBuffer;
    inputBuffer = null;
    return input;
}

async function waitForInput() {
    await new Promise((resolver) => {
        inputPromise = resolver;
        input.removeAttribute("disabled");
        input.value = "";
    });
    input.setAttribute("disabled", "");
    return getInput();
}

class SIMASVariable {
   constructor(value, type) {
        this.value = value;
        this.type = type;
    }

    get number() {
        let num = undefined;
        switch (this.type) { // it's fucking wild js lets you treat strings as switch cases. oh well
            case "num": return this.value;
            case "bool": return this.value ? 1 : 0;
            case "str": return (isNaN((num = Number.parseFloat(this.value))) ? 0.0 : num);
            default: return 0.0;
        }
    }

    get string() {
        return this.type === "str" ? this.value : this.value.toString();
    }

    get boolean() {
        switch (this.type) {
            case "num": return this.number != 0;
            case "str": return this.value.toLowerCase() === "true";
            case "bool": return this.value;
            default: return false;
        }
    }

    setAsType(value, type) {

    }

    static forName(name) {

    }
}

class SIMASInstruction {
    constructor(operation, args) {
        this.operation = operation;
        this.args = args;
    }

    get name() {
        return this.operation.name;
    }

    async execute() {
        const isOk = await this.operation.func(this.args); // returns true if a-ok, undefined / null / false if not ok
        return isOk;
    }
}

class SIMASOperation {
    constructor(name, func, minArgs, maxArgs, argumentClassifications) { // classifications should be an array of sets of allowed argument types for each argument
        this.name = name;
        this.minArgs = minArgs;
        this.maxArgs = maxArgs;
        this.func = func;
        this.argumentClassifications = argumentClassifications;
        operations.set(name, this);
    }

    instruction(args) {
        if (this.minArgs != undefined && args.length < this.minArgs) {
            log(`Instruction ${this.name} must have at least ${this.minArgs} arguments, only ${args.length} were provided.`);
            return null;
        }

        if (this.maxArgs != undefined && args.length > this.maxArgs) {
            log(`Instruction ${this.name} may only have up to ${this.maxArgs} arguments, but ${args.length} were provided.`);
            return null;
        }

        for (let i = 0; i < args.length; i++) {
            if (!this.argumentClassifications[i].has(args[i].classification)) {
                const allowed = [...this.argumentClassifications[i]];
                log(`For instruction ${this.name}, only arguments of type ${allowed.join(", ")} are allowed, you provided an argument of type ${args[i].classification} with argument "${args[i].argument}".`);
                return null;
            }
        }

        return new SIMASInstruction(this, args);
    }
}

class SIMASRuntime {
    constructor(input) {
        const tokenised = parser(input);
        const instructions = [];

        this.greatSuccess = false;

        if (!tokenised || tokenised.length < 1) return;
        
        for (let i = 0; i < tokenised.length; i++) {
            if (tokenised[i].length === 0) continue;
            const instructionString = tokenised[i][0];
            if (instructionString.charAt(0) === "@") continue;
            const operation = operations.get(instructionString.toLowerCase());
            if (!operation) {
                log(`The instruction "${instructionString}" is not recognised by the SIMAS demo.`);
                return null;
            }
            const instruction = operation.instruction(tokenised[i].slice(1));
            if (instruction == null) return null;
            instructions.push(instruction);
        }

        this.instructions = instructions;

        this.stack = this.stack;
        

        this.programCounter = 0;

        this.resolver = null;
        this.promise = new Promise((resolver) => {this.resolver = resolver});
        this.greatSuccess = true;
    }

    async run() {
        for (; this.programCounter < this.instructions.length; this.programCounter++) {
            let result = await this.instructions[this.programCounter].execute();
            if (result !== true) break;
        }
        this.finishRunning();
    }

    finishRunning() {
        runtimeState = null;
        this.resolver();
    }
}

// begin clanker code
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
      inner !== undefined ? match : sentinel
    );
  return normalised ? normalised.split(sentinel) : [];
}

const ESCAPE_MAP = {
  '\\\\': '\\',
  '\\"': '"',
  '\\t': '\t',
  '\\r': '\r',
  '\\n': '\n',
};

function formatEscapes(input) { // again, thank you gemini, though i should probably learn how to do regex at some point (even if it looks like satanspawn)
  const text = typeof input === 'string' ? input : String(input ?? '');
  return text.replace(/\\(?:\\|"|t|r|n)/g, (match) => ESCAPE_MAP[match] ?? match);
}
// end clanker code

function verifyName(name) {
    const lower = name.toLowerCase();
    if (name.charAt(0) === "$") return "Names starting with '$' are reserved.";
    if (types.has(lower)) return "Names cannot be the same as a type.";
    if (lower === "true" || lower === "false") return "Names may not be \"true\" or \"false\".";
    if (lower === "in") return "The \"in\" name is reserved by SIMAS for input.";
    if (isNaN(Number.parseFloat(lower))) return "Names may not start with a number.";
    if (/[^a-zA-Z0-9]/.test(str)) return "Names must only consist of alphanumeric characters."; // again, regex copied from google cause fuuuuuck regex
    return true;
}

function classifyArgument(argument) { // mm i love stringly typed
    const lower = argument.toLowerCase();
    if (types.has(lower)) return "typeName";
    if (!isNaN(Number.parseFloat(argument))) return "literalNumber";
    if (lower === "true" || lower === "false") return "literalBoolean";
    if (lower.length >= 2 && lower.charAt(0) === '"' && lower.charAt(lower.length - 1) === '"') return "literalString";
    if (lower === "in") return "input";
    return "symbolName";
}

function parser(inputStr) { // back to human written code because i know how to take it from here 
    const lines = splitOutsideQuotes(inputStr);
    if (lines.length === 1 && lines[0] === "") return null; // it'll always be at least 1 (blank element)

    if (lines[lines.length - 1] !== "") {
        log("Code MUST be terminated in a semicolon.");
        return null;
    }

    lines.pop(); // remove empty element at end

    const instructions = [];
    lines.forEach((instruction) => {
        const tokens = splitWhitespaceOutsideQuotes(instruction);
        for (let i = 0; i < tokens.length; i++) {
            const arg = formatEscapes(tokens[i]);
            if (i === 0) {
                tokens[i] = arg; 
                continue;
            }
            tokens[i] = {
                argument: arg,
                classification: classifyArgument(arg)
            };
            if (arg.length > 2 && tokens[i].classification === "literalString") tokens[i].argument = arg.substring(1, arg.length - 2);
            else if (tokens[i].classification === "literalString") tokens[i].argument = "";
        }
        instructions.push(tokens);
    });
    return instructions;
}

function log(string) {
    output.innerText += string + "\n";
}

function printout(string) {
    output.innerText += string;
}

function makeClassifications() {
    const args = [];
    for (let i = 0; i < arguments.length; i++) {
        const classifications = new Set();
        arguments[i].forEach((classification) => classifications.add(classification));
        args.push(classifications);
    }
    return args;
}

async function runDemo() {
    if (runtimeState != null) await runtimeState.promise;
    output.innerText = null;
    runtimeState = new SIMASRuntime(document.getElementById("code-editor").value);
    if (!runtimeState.greatSuccess) { runtimeState = null; return; }
    await runtimeState.run();
}

async function printc(args) {
    printout(args[0].argument);
    return true;
}

async function print(args) {
    
}

function registerOps() {
    types.add("num");
    types.add("bool");
    types.add("str");
    blockTypes.add("fun");
    blockTypes.add("block");
    blockTypes.add("struct");
    new SIMASOperation("printc", printc, 1, 1, makeClassifications(["literalString"]));
}