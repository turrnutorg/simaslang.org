"use strict";

/*
    QDMAS - quick n' dirty SIMAS
    demo for SIMAS written by tuvalutorture, made for simaslang.org 
    based off tuvalutorture's Objective-CMAS architecture
    but without like
    all the extensibility provided by the objective-cmas runtime
    behaviours may differ from SIMASJS
    this file & its code is free to use so long as you keep this comment block
*/ 

const output = document.getElementById("simas-output");
const input = document.getElementById("simas-input");
const operations = new Map();
const types = new Set(["num", "bool", "str"]);
const blockTypes = new Set(["block", "fun", "struct"]);
const blockBehaviours = new Map();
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
        this.writable = true;
        this.writeProtectTriggered = false;
    }

    get data() {
        return this.value;
    }

    setWithType(data, type) {
        this.type = type;
        switch (type) {
            case "num": this.data = Number(data); break;
            case "str": this.data = data.toString(); break;
            case "bool": this.data = Boolean(data); break;
            default: break;
        }
        return this;
    }

    set data(data) {
        if (!this.writable) {
            log("You have tried to assign a variable to an immutable value (such as 'in' or a constant).");
            this.writeProtectTriggered = true;
            return;
        }
        this.value = data;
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

    static createImmutable(value, type) {
        let newvar = new SIMASVariable(value, type);
        newvar.writable = false;
        return newvar;
    }

    static varFromConstArg(argument) {
        switch (argument.classification) {
            case "literalNumber": return SIMASVariable.createImmutable(Number.parseFloat(argument.argument), "num"); 
            case "literalBoolean": return SIMASVariable.createImmutable(argument.argument.toLowerCase() === "true", "bool");
            case "literalString": return SIMASVariable.createImmutable(argument.argument, "str");
            default: return null;
        }
    }

    static makeVar(value, type, name) {
        if (verifyName(name) !== true) return null;
        const newvar = new SIMASVariable(value, type);
        runtimeState.stack[runtimeState.stack.length - 1].variables.set(name, newvar);
        return newvar;
    }

    static varFromName(name, make) {
        let variable = undefined;
        console.log(runtimeState.stack);
        for (let i = runtimeState.stack.length - 1; i >= 0 && variable == undefined; i--) variable = runtimeState.stack[i].variables.get(name);
        return variable ?? (make == true ? SIMASVariable.makeVar(null, null, name) : undefined);
    }

    static structMemberFromName(name) {
        const tokens = name.split("->");
        if (tokens[tokens.length - 1] === "") {
            log(`Struct member names (${name}) may not be empty.`);
            return null;
        }
        let struct = undefined;
        for (let i = runtimeState.stack.length - 1; i >= 0 && struct == undefined; i--) struct = runtimeState.stack[i].structs.get(tokens[0]);
        if (struct == undefined) return struct;
        let idx = 1;
        let member = undefined;
        for (; idx < tokens.length; idx++) {
            let memberName = tokens[idx];
            member = struct.children.get(memberName);
            if (member == undefined) {
                log(`Struct member ${memberName} is not a valid member of struct ${tokens[0]}, of type ${struct.type}.`);
                return null;
            }
            if (!(member instanceof SIMASBlock)) break; // actual var found
        };
        return member;
    }

    static async forName(name, make) {
        return name.toLowerCase() === "in" ? (SIMASVariable.createImmutable(await waitForInput(), "str")) : (name.includes("->") ? SIMASVariable.structMemberFromName(name) : SIMASVariable.varFromName(name, make));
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

    toString() {
        let str = this.operation.name.toUpperCase();
        this.args.forEach((arg) => {
            str += ` ${arg.argument}`;    
        });
        str += ";";
        return str;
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
            if (this.argumentClassifications != undefined && this.argumentClassifications[i] != undefined && !this.argumentClassifications[i].has(args[i].classification)) {
                const allowed = [...this.argumentClassifications[i]];
                log(`For instruction ${this.name}, only arguments of type ${allowed.join(", ")} are allowed, you provided an argument of type ${args[i].classification} with argument "${args[i].argument}".`);
                return null;
            }
        }

        return new SIMASInstruction(this, args);
    }
}

// structs will store children members in children since nothing can be nested inside structs
class SIMASBlock {
    constructor(programCounter, type) {
        this.labels = new Map();
        this.children = new Map();

        this.start = programCounter;
        this.end = 0; // sentinel

        this.isRoot = type === "";
        this.type = type;
        this.behaviour = blockBehaviours.get(type);

        this.parent = null;
    }
    
    static parseBlocks(pc, type) {
        console.log("e");
        const block = new SIMASBlock(pc, type);
        const instructions = runtimeState.instructions;
        let i = 0;
        for (i = pc + Number(!block.isRoot); i < instructions.length; i++) {
            const inst = instructions[i];
            if (inst.operation.name !== "end" && ((block.behaviour.blacklist && block.behaviour.blacklist.has(inst.operation.name)) || (block.behaviour.whitelist && !block.behaviour.whitelist.has(inst.operation.name)))) {
                log(`Instruction ${inst.operation.name} is not allowed in blocks of type ${block.type}.`);
                return null;
            } else if (blockTypes.has(inst.operation.name)) {
                if (!block.behaviour.nestable && !block.isRoot) {
                    log(`Blocks of type ${block.type} cannot be nested within other blocks.`);
                    return null;
                }
                const newBlock = SIMASBlock.parseBlocks(i, inst.operation.name);
                if (newBlock == null) return null; 
                newBlock.parent = block;
                block.children.set(i, newBlock);
                i = newBlock.end;
            } else if (inst.operation.name === "end") {
                if (block.isRoot) {
                    log("An 'end' instruction has occured without being within a block.");
                    return null;
                } else if (inst.args[0].argument.toLowerCase() !== block.type) {
                    log(`A block of type ${block.type} was improperly ended with an end for type ${inst.args[0].argument.toLowerCase()}.`);
                    return null;
                }
                block.end = i;
                return block.behaviour.onRegister(block, inst.args); // returns either null, if an issue, or the block itself
            }
        }

        if (!block.isRoot) {
            log(`A block of type ${block.type} was not properly paired with a matching "end ${block.type};".`);
            return null;
        }
        return block;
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
        this.stack = [];
        this.baseBlock = null;

        this.functions = new Map();

        this.programCounter = 0;

        this.resolver = null;
        this.promise = new Promise((resolver) => {this.resolver = resolver});
        this.greatSuccess = true;
    }

    async run() {
        for (; this.programCounter < this.instructions.length; this.programCounter++) {
            let result = await this.instructions[this.programCounter].execute();
            if (result !== true) {
                log(`Failed instruction: ${this.instructions[this.programCounter].toString()}`);
                break;
            }
        }
        this.finishRunning();
    }

    pushStack(block) {
        const frame = {
            variables: new Map(),
            structs: new Map(),
            parent: block.isRoot ? null : this.stack[this.stack.length - 1],
            block: block,
            child: null,
            data: null
        };
        if (frame.parent) frame.parent.child = frame;
        this.stack.push(frame);
    }

    popStack() {
        const frame = this.stack.pop();
        frame.parent.child = null;
    }

    removeFromStack(frame) {
        if (frame == null || frame == undefined || frame.parent == null || frame.parent.block.isRoot) {
            this.stack = [];
            this.pushStack(this.baseBlock);   
        }
        const idx = this.stack.findIndex(f => f == frame);
        this.stack.splice(idx, 1);
        let child = frame.child;
        while (child) {
            this.removeFromStack(child);
            child.parent.child = null;
            child = child.child;
        }
        frame.parent.child = null;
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
    if (!isNaN(Number.parseFloat(lower))) return "Names may not start with a number.";
    if (/[^a-zA-Z0-9]/.test(name)) return "Names must only consist of alphanumeric characters."; // again, regex copied from google cause fuuuuuck regex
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
        while (tokens[0].toLowerCase() === "please") tokens.shift();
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
            if (arg.length >= 2 && tokens[i].classification === "literalString") tokens[i].argument = arg.substring(1, arg.length - 1);
        }
        if (tokens.length > 0) instructions.push(tokens);
    });
    return instructions;
}

function log(string) {
    console.log(string);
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
    if (!runtimeState.greatSuccess || (runtimeState.baseBlock = SIMASBlock.parseBlocks(0, "")) == null) { runtimeState = null; return; }
    runtimeState.pushStack(runtimeState.baseBlock);
    await runtimeState.run();
}

async function printv(args) {
    const variable = await SIMASVariable.forName(args[0].argument);
    if (variable == undefined || variable == null) {
        log(`The printer cannot magically conjure up variable ${args[0].argument}.`);
        return false;
    } 
    printout(variable.string);
    return true;
}

async function blockThings(args) {
    let block = runtimeState.stack[runtimeState.stack.length - 1].block.children.get(runtimeState.programCounter);
    if (!block) {
        log("Well... this is embarassing. The runtime just tried to enter a non-existent block. Sorry!");
        return false;
    }
    runtimeState.stack.push(block);
    block.behaviour.onEnter(block);
    return true;
}

async function endBlock(args) {
    let block = runtimeState.stack[runtimeState.stack.length - 1];
    if (!block) {
        log("Well... this is embarassing. The runtime just tried to end a non-existent block. Sorry!");
        return false;
    }
    block.block.behaviour.onEnd(block);
    return true;
}

async function heavensAbove(args) {

}

function makeJump(name) {
    let frame = runtimeState.stack[runtimeState.stack.length - 1];
    let label = undefined;
    let notRoot = false;
    do {
        notRoot = !frame.block.isRoot;
        label = frame.block.labels.get(name);
        if (label == undefined && notRoot) {
            let parent = frame.parent;
            runtimeState.removeFromStack(frame);
            frame = parent;
        }
    } while ((frame != null && notRoot) && label == undefined);
    if (label == undefined) {
        log(`Label ${name} cannot be found.`);
        return false;
    }
    runtimeState.programCounter = label;
    return true;
}

async function jump(args) {

}

async function mathematics(args, math) {
    const operand1 = await SIMASVariable.forName(args[1].argument);
    if (operand1 == undefined || operand1 == null) { log(`Variable ${args[1].argument} does not exist, and hence, cannot have math done to it.`); return false; }
    let operand2 = await SIMASVariable.forName(args[2].argument);
    if (!operand2 && args[2].classification != "symbolName") {
        log(`Variable ${args[2].argument} does not exist, and hence cannot be combined with ${args[1].argument}.`);
        return false; 
    } else if (!operand2) {
        operand2 = SIMASVariable.varFromConstArg(args[2]);
    }
    let result;
    switch (math) {
        case "+": result = operand1.number + operand2.number; break;
        case "-": result = operand1.number - operand2.number; break;
        case "*": result = operand1.number * operand2.number; break;
        case "/": 
            if (operand2.number === 0) {
                log("You cannot divide by zero, idiot.");
                return false;
            }
            result = operand1.number / operand2.number; break;
    }
    operand1.setWithType(result, args[0].argument.toLowerCase());
    return true;
}

function registerOps() {
    blockBehaviours.set("", {
        blacklist: new Set(["ret"]),
        whitelist: null,
        cleanup: (block) => {},
        onRegister: (block, args) => {return block;},
        onEnter: (block) => {},
        onEnd: (block) => {},
        nestable: false
    });
    blockBehaviours.set("fun", {
        blacklist: null,
        whitelist: null,
        cleanup: (block) => {
            let theFunc = runtimeState.stack.findLastIndex((frame) => frame.block == block);
            
        },
        onRegister: (block, args) => {return block;},
        onEnter: (block) => {runtimeState.programCounter = block.end;},
        onEnd: (block) => {runtimeState.programCounter = block.start;},
        nestable: false
    });
    blockBehaviours.set("block", {
        blacklist: new Set(["ret"]),
        whitelist: null,
        cleanup: (block) => {},
        onRegister: (block, args) => {return block;},
        onEnter: (block) => {},
        onEnd: (block) => {runtimeState.removeFromStack(runtimeState.stack[runtimeState.stack.length - 1]);}, // should be the last
        nestable: true
    });
    blockBehaviours.set("struct", {
        blacklist: null,
        whitelist: new Set([...types, "new"]),
        cleanup: (block) => {},
        onRegister: (block, args) => {return block;},
        onEnter: (block) => {},
        onEnd: (block) => {},
        nestable: false
    });
    new SIMASOperation("printc", async (args) => {printout(args[0].argument); return true;}, 1, 1, makeClassifications(["literalString"]));
    new SIMASOperation("print", printv, 1, 1, makeClassifications(["symbolName", "input"]));
    new SIMASOperation("println", async (args) => {printout("\n"); return true;}, 0, 0);
    new SIMASOperation("prints", async (args) => {printout(" "); return true;}, 0, 0);
    new SIMASOperation("add", async (args) => {return await mathematics(args, "+");}, 3, 3, makeClassifications(["typeName"], ["symbolName"], ["symbolName", "literalNumber", "input"]));
    new SIMASOperation("sub", async (args) => {return await mathematics(args, "-");}, 3, 3, makeClassifications(["typeName"], ["symbolName"], ["symbolName", "literalNumber", "input"]));
    new SIMASOperation("mul", async (args) => {return await mathematics(args, "*");}, 3, 3, makeClassifications(["typeName"], ["symbolName"], ["symbolName", "literalNumber", "input"]));
    new SIMASOperation("div", async (args) => {return await mathematics(args, "/");}, 3, 3, makeClassifications(["typeName"], ["symbolName"], ["symbolName", "literalNumber", "input"]));
    new SIMASOperation("end", endBlock, 1, 1);
    new SIMASOperation("block", blockThings, 0, 0);
    new SIMASOperation("heaven", async (args) => {window.location.href = "/heaven/"; return true;}, 0, 0);
}