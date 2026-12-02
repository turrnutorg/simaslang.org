function awaken() {
    const hamburgerBtn = document.getElementById("hamburger-btn");
    const navLinks = document.getElementById("nav-links");
    const navLinksDiv = document.getElementById("nav-links-div");
    const main = document.getElementById("stuffs");

    hamburgerBtn.addEventListener("click", async () => {
        const isOpen = navLinks.classList.toggle("open");
        navLinksDiv.classList.toggle("open");
        hamburgerBtn.setAttribute("aria-expanded", isOpen);
        isOpen ? main.setAttribute("class", "burger-blur") : main.removeAttribute("class"); // stuffs doesnt use classes so
        const anim = main.animate(
            [{ filter: 'blur(0px)' }, { filter: 'blur(10px)' }],
            {
                duration: 200,
                easing: "ease-in-out",
                fill: isOpen ? "forwards" : "backwards"
            }
        );
        isOpen ? anim.play() : anim.reverse();
    });
}