async function loadDocs() {
    try {
        let jason = await fetch("/docs/instructions.json");
        if (!jason.ok) throw new Error("uhhh shit failed, " + jason.status);
        jason = await jason.json();
        return jason;
    } catch (error) {
        console.error("whoops, something went wrong, " + error);
        return null;
    }
}

function buildTypes(documentation) {
    const types = documentation.types;
    const elements = [];
    types.forEach(element => {
        const div = document.createElement("div");
        const header = document.createElement("h3");
        const description = document.createElement("p");
        div.setAttribute("class", "container info-card");
        header.innerText = element.name;
        description.innerText = element.description;
        div.appendChild(header);
        div.appendChild(description);
        elements.push(div);
    });
    return elements;
}

function buildSection(section) {
    const division = document.createElement("div");
    division.setAttribute("class", "container");
    const heading = document.createElement("h2");
    heading.setAttribute("style", "text-align: center;");
    heading.innerText = section.name;
    const desc = document.createElement("p");
    desc.setAttribute("style", "text-align: center;");
    desc.innerText = section.description;
    division.appendChild(heading);
    division.appendChild(desc);
    section.instructions.forEach((inst) => {division.appendChild(buildInstruction(inst));});
    return division;
}

function buildInstruction(instruction) {
    const div = document.createElement("div");
    const header = document.createElement("h3");
    const description = document.createElement("p");
    const noteSection = document.createElement("ul");
    const operandSection = document.createElement("ul");

    div.setAttribute("class", "container info-card");

    header.innerText = instruction.name;
    description.innerText = instruction.description;
    
    instruction.notes.forEach((note) => {
        const item = document.createElement("li");
        item.innerText = note;
        noteSection.appendChild(item);
    });

    for (let i = 0; i < instruction.operands.length; i++) {
        const item = document.createElement("li");
        item.innerText = `OPERAND ${i + 1}: ${instruction.operands[i]}`;
        operandSection.appendChild(item);
    }

    div.appendChild(header);
    div.appendChild(description);
    div.appendChild(document.createElement("hr"));
    if (instruction.notes.length > 0) {
        const notesHeader = document.createElement("h4");
        notesHeader.innerText = "Notes:";
        div.appendChild(notesHeader);
        div.appendChild(noteSection);
        if (instruction.operands.length > 0) div.appendChild(document.createElement("hr"));
    }

    if (instruction.operands.length > 0) {
        const operandHeader = document.createElement("h4");
        operandHeader.innerText = "Operands:";
        div.appendChild(operandHeader);
        div.appendChild(operandSection);
    }

    return div;
}