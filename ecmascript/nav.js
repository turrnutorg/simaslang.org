function awaken() {
    const hamburgerBtn = document.getElementById("hamburger-btn");
    const navLinks = document.getElementById("nav-links");
    const navLinksDiv = document.getElementById("nav-links-div");
    const main = document.getElementById("stuffs");

    hamburgerBtn.addEventListener("click", async () => {
        const toggle = () => {navLinks.classList.toggle("open"); navLinksDiv.classList.toggle("open");};
        const isOpen = main.classList.toggle("burger-blur");
        hamburgerBtn.setAttribute("aria-expanded", isOpen);
        isOpen && toggle();
        const bluranim = main.animate(
            [{ filter: 'blur(0px)' }, { filter: 'blur(10px)' }],
            {
                duration: 200,
                easing: "ease-in-out",
                fill: isOpen ? "forwards" : "backwards"
            }
        );
        const dropdownanim = navLinks.animate(
            [{clipPath: 'inset(0 0 100% 0)'}, {clipPath: 'inset(0 0 0% 0)'}],
            { duration: 200, easing: "cubic-bezier(0.25, 1, 0.5, 1)", fill: isOpen ? "forwards" : "backwards" }
        );
        isOpen ? bluranim.play() : bluranim.reverse();
        isOpen ? dropdownanim.play() : dropdownanim.reverse();
        await dropdownanim.finished;
        !isOpen && toggle();
    });
}