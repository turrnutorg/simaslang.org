# simaslang.org
Website for [simaslang.org](https://simaslang.org), the official website of the SIMAS Programming Language. <br>
Alternatively, [simas.turrnut.com](https://simas.turrnut.com) also hosts a mirror of this website, synced to the latest commit. <br>

Uses HTML/CSS/JS (no frameworks).

## Site Directory
This site contains:
- Home page (`/`)
- About SIMAS (`/about/`)
- Implementations Directory (`/implementations/`)
    - SIMASJS Page (`/implementations/SIMASJS/`)
    - Objective-CMAS Page (`/implementations/Objective-CMAS/`)
    - CMAS Page (`/implementations/CMAS/`)
- Documentation (`/docs/`)
- SIMAS Newsfeed (`/newsfeed/`)
- Hidden Page (`/hell/`) 

## How to run
Due to the site's usage of things like `fetch()`, you *cannot* run the website directly from `index.html`. <br>
You **must** set up a web server, which will then allow you to visit the site in its entirety. <br>
If you're just hosting locally to check it out, I suggest using the *Live Server* VSCօde extension, which sets up a local web server automatically. <br>
Otherwise, a web server like Apache or nginx should be fine. (or github pages :3)