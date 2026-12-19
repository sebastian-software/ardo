# Changelog

## [7.0.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.13.1...ardo-v7.0.0) (2026-12-19)


### ⚠ BREAKING CHANGES

* ardo build now stops on problems Ardo 6 let through: route files whose URLs are the same after Unicode normalization and case folding (Guide.md next to guide/index.md, straße.md next to strasse.md); an outDir, or the output folder of any Vite environment, that is, sits inside or contains the public or routes folder; and co-located SVGs with <foreignObject>, <script>, on… handlers, javascript: URLs or <!ENTITY> published by .md pages or posts (default draw.io and Mermaid CLI exports). API pages for top-level declarations named index or home move to an -export URL (namespaces keep theirs). On a bare page that no sidebar section matches, such as the default home page, useArdoSidebar() no longer returns the first section's generated items and useArdoContext().sidebarSection is undefined; add the home page to the section's match to restore both. ArdoRoot renders a back-to-top button by default; backToTop={false} turns it off. The "Fix the stricter build checks" and "Rebuild home page navigation from the sidebar" sections of the Ardo 7 upgrade guide describe each change.
* the layout's main element is now #ardo_main instead of #main-content, and the app root is #ardo_app instead of #ardo-app. On wide frames in the default viewport scroll mode, .ardo-main-scroll scrolls instead of <main>, and the footer follows <main>. ArdoFooter no longer sets role="contentinfo". Update custom skip links, selectors and scroll code as the "Update layout ids and scroll code" section of the Ardo 7 upgrade guide describes.
* align navigation targets, path matching and last-updated options ([#876](https://github.com/sebastian-software/ardo/issues/876))
* make the root types-only and standardize public content names ([#875](https://github.com/sebastian-software/ardo/issues/875))

### Features

* add a back-to-top button to the default layout ([#878](https://github.com/sebastian-software/ardo/issues/878)) ([b6d6011](https://github.com/sebastian-software/ardo/commit/b6d601120e8769d0e59e85855d61f977c4216fc1))
* align navigation targets, path matching and last-updated options ([#876](https://github.com/sebastian-software/ardo/issues/876)) ([5486e1d](https://github.com/sebastian-software/ardo/commit/5486e1df74dde02493da9d4a1efb52912f75de4a))
* make the root types-only and standardize public content names ([#875](https://github.com/sebastian-software/ardo/issues/875)) ([283723c](https://github.com/sebastian-software/ardo/commit/283723c8aa513875a70ec78977e8046d6a25a2d3))


### Bug Fixes

* API page descriptions, sitemap dates and share images ([#918](https://github.com/sebastian-software/ardo/issues/918)) ([bab5713](https://github.com/sebastian-software/ardo/commit/bab571321f052633110ce3fa4cbf8f870712a3ac))
* clearer CLI errors, quieter build logs, recoverable snapshot locks ([#919](https://github.com/sebastian-software/ardo/issues/919)) ([e51510a](https://github.com/sebastian-software/ardo/commit/e51510a76a249751bda2729cf90f7ee3fb1a4ddd))
* footer landmark, footer tap targets, layout ids, theme toggle and sidebar first paint ([#925](https://github.com/sebastian-software/ardo/issues/925)) ([ddcde4a](https://github.com/sebastian-software/ardo/commit/ddcde4ad963015ae35e4733f9e1a53315d078141))
* keep 404 locale links on the site and reject active SVGs in .md routes ([#916](https://github.com/sebastian-software/ardo/issues/916)) ([0ceb5d9](https://github.com/sebastian-software/ardo/commit/0ceb5d985ad4348e9f20e7c868f258bacaec95bd))
* keep 6.x label sets typing and document the 7.0 breaking changes ([#928](https://github.com/sebastian-software/ardo/issues/928)) ([6039b37](https://github.com/sebastian-software/ardo/commit/6039b37c0f5e8510acd1037809ef46eeb95f6736))
* keep dev pages working with bad frontmatter and stop rereading every page on save ([#920](https://github.com/sebastian-software/ardo/issues/920)) ([f479fd7](https://github.com/sebastian-software/ardo/commit/f479fd7a724bb8989011ae68817bb6b709f2285b))
* release the snapshot lock safely when interrupted ([#926](https://github.com/sebastian-software/ardo/issues/926)) ([5804f2c](https://github.com/sebastian-software/ardo/commit/5804f2c990c4151d8b26bbf348473707d8698efd))
* route collisions, linked folders, API index slugs, outDir checks and link-position speed ([#917](https://github.com/sebastian-software/ardo/issues/917)) ([4a58d77](https://github.com/sebastian-software/ardo/commit/4a58d774aa70bd8acb39e021947ba458653bb6e1))
* track the layout's scroller in the back-to-top button ([#927](https://github.com/sebastian-software/ardo/issues/927)) ([cf61946](https://github.com/sebastian-software/ardo/commit/cf61946ab86d66eccaacff5c030411449ab0c7a9))


### Performance

* load less JS and fewer bytes on docs pages ([#924](https://github.com/sebastian-software/ardo/issues/924)) ([a8f7b54](https://github.com/sebastian-software/ardo/commit/a8f7b5466ae0521086933ff3768051c6d9c719e3))
* load search headings first and fetch the full text in shards ([#922](https://github.com/sebastian-software/ardo/issues/922)) ([dc527b8](https://github.com/sebastian-software/ardo/commit/dc527b87ef562f7fc0d6210836f29669cb906cee))


### Documentation

* publish the Ardo 7 upgrade guide and align the API install pins ([#921](https://github.com/sebastian-software/ardo/issues/921)) ([296de7f](https://github.com/sebastian-software/ardo/commit/296de7f622033189f9ac02bc152466d87cf6a540))

## [6.13.1](https://github.com/sebastian-software/ardo/compare/ardo-v6.13.0...ardo-v6.13.1) (2026-12-15)


### Bug Fixes

* update CLI tracking and align native API test fixtures ([#870](https://github.com/sebastian-software/ardo/issues/870)) ([013fd5b](https://github.com/sebastian-software/ardo/commit/013fd5b3f40df0a344c8e54b9c591d9e065aaf3e))


### CI/CD

* refresh v6 build and test dependencies and workflow pins ([#871](https://github.com/sebastian-software/ardo/issues/871)) ([4b79379](https://github.com/sebastian-software/ardo/commit/4b79379d90698b4e92bc03870c9c802993673a6d))

## [6.13.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.12.0...ardo-v6.13.0) (2026-12-14)


### Features

* capture and restore versioned documentation snapshots ([#862](https://github.com/sebastian-software/ardo/issues/862)) ([bfa18bc](https://github.com/sebastian-software/ardo/commit/bfa18bca6e9d5c389c272e9f2cd86b2488ecd959))
* customize generated sidebars and share navigation with custom headers ([#859](https://github.com/sebastian-software/ardo/issues/859)) ([ca793d8](https://github.com/sebastian-software/ardo/commit/ca793d860a9070d274c0ce51ad05c352d12197f1))
* document public package exports and publish OpenAPI schemas ([#861](https://github.com/sebastian-software/ardo/issues/861)) ([abf6995](https://github.com/sebastian-software/ardo/commit/abf69955a2b9d966d910d219b2be3e0e42045a03))
* group search results by page and recover common typos ([#854](https://github.com/sebastian-software/ardo/issues/854)) ([33c38cf](https://github.com/sebastian-software/ardo/commit/33c38cf4d85f5db83f92fd7a4f0362fb97f931ff))
* link article sections and breadcrumbs and simplify navigation landmarks ([#865](https://github.com/sebastian-software/ardo/issues/865)) ([334d8dd](https://github.com/sebastian-software/ardo/commit/334d8dd3c10757cdb2177432e45cd02053b95707))
* localize API references and document namespace exports ([#868](https://github.com/sebastian-software/ardo/issues/868)) ([5cc1209](https://github.com/sebastian-software/ardo/commit/5cc1209c9b96a9fbeb7d3cfa2ded180edc2d9a88))
* preserve MDX state during edits and simplify CLI output ([#869](https://github.com/sebastian-software/ardo/issues/869)) ([7e5d047](https://github.com/sebastian-software/ardo/commit/7e5d0479f29d96e4bae668744f082a4f56dfbfd3))
* serve agent exports in dev and read Markdown through WebMCP ([#867](https://github.com/sebastian-software/ardo/issues/867)) ([0643349](https://github.com/sebastian-software/ardo/commit/064334985dd00060b79b60e1a47001b580fb4ee1))
* share color scheme state and expose article customization hooks ([#863](https://github.com/sebastian-software/ardo/issues/863)) ([c0ecc23](https://github.com/sebastian-software/ardo/commit/c0ecc239ff91642566566cafd8d5db4ffdaeaa7b))
* support partial translations and unprefixed default locale URLs ([#860](https://github.com/sebastian-software/ardo/issues/860)) ([a06e2cc](https://github.com/sebastian-software/ardo/commit/a06e2cc65c1b7ad426fdc7f8826984836c1dc082))
* synchronize package manager tabs across pages and reloads ([#864](https://github.com/sebastian-software/ardo/issues/864)) ([86724bc](https://github.com/sebastian-software/ardo/commit/86724bc4384d886fe825b87f31cd45f959cdcca2))
* type route modules and collections and document custom pages ([#857](https://github.com/sebastian-software/ardo/issues/857)) ([da9076c](https://github.com/sebastian-software/ardo/commit/da9076c7b1565e407987b0521503f00284d22d7a))


### Bug Fixes

* localize static 404 pages and honor explicit homepage layouts ([#858](https://github.com/sebastian-software/ardo/issues/858)) ([1c788db](https://github.com/sebastian-software/ardo/commit/1c788db41a59e640e0ce90eca96ef22790c4dd56))
* scroll the document on phones and keep the active outline entry visible ([#853](https://github.com/sebastian-software/ardo/issues/853)) ([994d3d7](https://github.com/sebastian-software/ardo/commit/994d3d756bc1665cff1ae2621cd2c43f0de41136))
* use authored source paths for edit links and Git dates ([#856](https://github.com/sebastian-software/ardo/issues/856)) ([5dedc0f](https://github.com/sebastian-software/ardo/commit/5dedc0f10364b1242b7986385560383662f60482))
* use themed links for post authors and publication metadata ([#866](https://github.com/sebastian-software/ardo/issues/866)) ([e6df4d6](https://github.com/sebastian-software/ardo/commit/e6df4d666643e5e39b2c1352d1d6959a304401a6))

## [6.12.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.11.0...ardo-v6.12.0) (2026-12-14)


### Features

* prepare responsive images from ordinary imports in TSX routes ([#842](https://github.com/sebastian-software/ardo/issues/842)) ([085f00d](https://github.com/sebastian-software/ardo/commit/085f00d7c057946a1d7678067da0510dea7bbfdf)), closes [#775](https://github.com/sebastian-software/ardo/issues/775)
* publish focused agent indexes by language, section and version ([#852](https://github.com/sebastian-software/ardo/issues/852)) ([cbeb42e](https://github.com/sebastian-software/ardo/commit/cbeb42e3f05074fd2c027fb092af233144e98123))


### Bug Fixes

* catch broken routes, content and configuration in ardo check ([#847](https://github.com/sebastian-software/ardo/issues/847)) ([a486186](https://github.com/sebastian-software/ardo/commit/a4861860f2953ee9468b7c9c4d43a344f8d0131f))
* diagnose frontmatter mistakes and guide migrations to Ardo 6 ([#851](https://github.com/sebastian-software/ardo/issues/851)) ([0a3bb4b](https://github.com/sebastian-software/ardo/commit/0a3bb4b7262eba3377c12a6cb91a2fca0e637a91))
* keep keyboard focus inside dialogs and increase focus contrast ([#846](https://github.com/sebastian-software/ardo/issues/846)) ([d1f02e5](https://github.com/sebastian-software/ardo/commit/d1f02e5b7d6a9e441be417b1647ee1552b0ed99d))
* make Markdown pages discoverable and preserve MDX content ([#848](https://github.com/sebastian-software/ardo/issues/848)) ([6f74c7c](https://github.com/sebastian-software/ardo/commit/6f74c7cd797f7b8a97c39d83b4273d90b164641e))
* open mobile navigation at the current page and enlarge touch targets ([#850](https://github.com/sebastian-software/ardo/issues/850)) ([f588d75](https://github.com/sebastian-software/ardo/commit/f588d752816783fa123c32957c0e33bf492b537e))
* open version start pages and document the supported layout slots ([#845](https://github.com/sebastian-software/ardo/issues/845)) ([521684a](https://github.com/sebastian-software/ardo/commit/521684a33577df4fe22373618385a153e35a5f24))
* preserve page content, resolve local assets and links, and streamline Ardo setup ([#844](https://github.com/sebastian-software/ardo/issues/844)) ([59484d3](https://github.com/sebastian-software/ardo/commit/59484d3e53556739a08d9111a48817bded701913))


### Tests

* wait for API publication and file watcher registration ([#849](https://github.com/sebastian-software/ardo/issues/849)) ([4c6ffaf](https://github.com/sebastian-software/ardo/commit/4c6ffafd318ce26bb06dc9acca4e4bd2809a9548))

## [6.11.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.10.1...ardo-v6.11.0) (2026-12-11)


### Features

* support right-to-left locales ([#774](https://github.com/sebastian-software/ardo/issues/774)) ([163162f](https://github.com/sebastian-software/ardo/commit/163162f8e63344f7356925a35aa0055d7afd4a25))


### Bug Fixes

* build absolute URLs from an origin siteUrl through one helper ([#734](https://github.com/sebastian-software/ardo/issues/734)) ([9296bec](https://github.com/sebastian-software/ardo/commit/9296bec5942179aadea2eeedfed627004b7552f4))
* classify components by signature and name default exports after their declaration ([#709](https://github.com/sebastian-software/ardo/issues/709)) ([e66f0b0](https://github.com/sebastian-software/ardo/commit/e66f0b055e11b01e2b42bf08f4849a94b77a23d3))
* deprecate the no-op routes option and reject routes.routesDir ([#725](https://github.com/sebastian-software/ardo/issues/725)) ([1c1acf7](https://github.com/sebastian-software/ardo/commit/1c1acf7bd8cf950324bc0907d66f52c015b9b94a)), closes [#612](https://github.com/sebastian-software/ardo/issues/612)
* escape titles and collapse descriptions in llms.txt ([#735](https://github.com/sebastian-software/ardo/issues/735)) ([6b0ea49](https://github.com/sebastian-software/ardo/commit/6b0ea49dbfe75ef509ec6f836cc85ce9a56af4a1))
* export the defineArdoConfig option types from ardo/config ([#741](https://github.com/sebastian-software/ardo/issues/741)) ([a6da99c](https://github.com/sebastian-software/ardo/commit/a6da99c1b1fd823c1693cd528970cb19005087a3))
* expose the site footer and header nav as named landmarks ([#732](https://github.com/sebastian-software/ardo/issues/732)) ([958350e](https://github.com/sebastian-software/ardo/commit/958350e38db0b750fffd2bfa44be530d05e17089))
* fail API generation when the native compiler exits ([#733](https://github.com/sebastian-software/ardo/issues/733)) ([d000459](https://github.com/sebastian-software/ardo/commit/d0004592f5863853135984c15b8c906ab136952b))
* follow system and cross-tab theme changes without a theme toggle ([#724](https://github.com/sebastian-software/ardo/issues/724)) ([477f1be](https://github.com/sebastian-software/ardo/commit/477f1be98daa184efa271e79fee5bf077d72c778))
* invalidate section sidebar modules only with the sidebars ([#778](https://github.com/sebastian-software/ardo/issues/778)) ([c40e6d9](https://github.com/sebastian-software/ardo/commit/c40e6d97f6b31957e5c4c5b70d98bf7d303ae8df))
* keep focus indicators visible in forced-colors mode ([#699](https://github.com/sebastian-software/ardo/issues/699)) ([6dad095](https://github.com/sebastian-software/ardo/commit/6dad0953a34095dcc9f7ca6dbcd66f6322a67a5d))
* keep generated titles lowercase after non-ASCII letters ([#706](https://github.com/sebastian-software/ardo/issues/706)) ([67ab0a6](https://github.com/sebastian-software/ardo/commit/67ab0a627aad9f874e8e5f24910ab1c7c18f68c7)), closes [#648](https://github.com/sebastian-software/ardo/issues/648)
* keep OpenAPI operations named index or home off the tag index route ([#752](https://github.com/sebastian-software/ardo/issues/752)) ([a1a668b](https://github.com/sebastian-software/ardo/commit/a1a668b414b368b3ff6bf5210dad19b672c61f24)), closes [#647](https://github.com/sebastian-software/ardo/issues/647)
* keep prepared images at the deployment root in versioned builds ([#721](https://github.com/sebastian-software/ardo/issues/721)) ([c9dd0c5](https://github.com/sebastian-software/ardo/commit/c9dd0c5f4e790dfe6089d5cf489569997dabe710))
* keep search results while typing and keep focus on Escape ([#707](https://github.com/sebastian-software/ardo/issues/707)) ([15267d2](https://github.com/sebastian-software/ardo/commit/15267d23c1a1600042df108f3a027deac7d505e1))
* make the unit tests pass on Windows ([#776](https://github.com/sebastian-software/ardo/issues/776)) ([1045765](https://github.com/sebastian-software/ardo/commit/1045765eb3cb13baaa0f321e0eabf9525693c9bb))
* mark header nav sections with aria-current="true" ([#756](https://github.com/sebastian-software/ardo/issues/756)) ([347bec5](https://github.com/sebastian-software/ardo/commit/347bec5154325f543987b1fffdc95ab292bcb903))
* mark only the exact sidebar page with aria-current="page" ([#695](https://github.com/sebastian-software/ardo/issues/695)) ([c716459](https://github.com/sebastian-software/ardo/commit/c716459110f42fa04577f6187c502184027fd6b5))
* match the publication index canonical to its sitemap entry ([#742](https://github.com/sebastian-software/ardo/issues/742)) ([f055543](https://github.com/sebastian-software/ardo/commit/f05554373adc7aae84a483abb7fd61bf82ff5b1f))
* name GPS-tagged images relative to the real project root ([#691](https://github.com/sebastian-software/ardo/issues/691)) ([02c2ef4](https://github.com/sebastian-software/ardo/commit/02c2ef4718fde8e04077fe8edd6af829c407517d))
* name namespace re-exports instead of reporting them as unresolved ([#764](https://github.com/sebastian-software/ardo/issues/764)) ([f3dde04](https://github.com/sebastian-software/ardo/commit/f3dde04892347bc21ef59ca630403d959de95328)), closes [#672](https://github.com/sebastian-software/ardo/issues/672)
* navigate version and language selects only on an explicit choice ([#715](https://github.com/sebastian-software/ardo/issues/715)) ([5ea3525](https://github.com/sebastian-software/ardo/commit/5ea35255ffefaf8afe631552e64e04586fd761d1))
* pass markdown.toc.level to the client config for DOM outlines ([#736](https://github.com/sebastian-software/ardo/issues/736)) ([c00dd81](https://github.com/sebastian-software/ardo/commit/c00dd819e1b9397fd0c8b52881f5e4e77e7dc29b)), closes [#613](https://github.com/sebastian-software/ardo/issues/613)
* prefetch pages under dotted bases and with dotted slugs ([#729](https://github.com/sebastian-software/ardo/issues/729)) ([ca6debf](https://github.com/sebastian-software/ardo/commit/ca6debfe79fd03ff1e0e65b3afe91ccb32f34ece))
* print the whole docs page without site chrome ([#713](https://github.com/sebastian-software/ardo/issues/713)) ([fb2f420](https://github.com/sebastian-software/ardo/commit/fb2f4204b33be26ba023df5968d580073ccf531d))
* re-extract API docs when a later build sees changed sources ([#739](https://github.com/sebastian-software/ardo/issues/739)) ([fd4ba9c](https://github.com/sebastian-software/ardo/commit/fd4ba9c0def4753e9f8e763ae4856de8976fdffe))
* read JSDoc block tags and file headers like TypeScript ([#743](https://github.com/sebastian-software/ardo/issues/743)) ([f0707c2](https://github.com/sebastian-software/ardo/commit/f0707c2d8ae6d5e658a75b8b33c89d66aba4b912))
* read page meta only from top-level frontmatter ([#698](https://github.com/sebastian-software/ardo/issues/698)) ([1baa6cb](https://github.com/sebastian-software/ardo/commit/1baa6cb1ab3be30b406e91cfafc01b1d873bfef1))
* reject a publication source inside the routes directory ([#696](https://github.com/sebastian-software/ardo/issues/696)) ([6f53458](https://github.com/sebastian-software/ardo/commit/6f534584f9df25d84a00e8e09bd78a972d9d481a))
* reject conflicting redirects and validate their shape ([#751](https://github.com/sebastian-software/ardo/issues/751)) ([e171e49](https://github.com/sebastian-software/ardo/commit/e171e49f40dc4203e64d87463fc21de848f739ad)), closes [#649](https://github.com/sebastian-software/ardo/issues/649)
* reject openapi on sites with i18n ([#728](https://github.com/sebastian-software/ardo/issues/728)) ([034544c](https://github.com/sebastian-software/ardo/commit/034544ccfe44777e8cc71371c1c33a31e64180f9)), closes [#651](https://github.com/sebastian-software/ardo/issues/651)
* reject srcDir, head and icon objects with migration links ([#720](https://github.com/sebastian-software/ardo/issues/720)) ([fa87c62](https://github.com/sebastian-software/ardo/commit/fa87c623dde314747f4231350728900ff9c1816b)), closes [#675](https://github.com/sebastian-software/ardo/issues/675) [#683](https://github.com/sebastian-software/ardo/issues/683)
* render [@see](https://github.com/see), [@throws](https://github.com/throws), [@since](https://github.com/since), and property examples in API pages ([#737](https://github.com/sebastian-software/ardo/issues/737)) ([d38541b](https://github.com/sebastian-software/ardo/commit/d38541bdcb774911b4d0a2b03b21ec07476bef9e))
* render member modifiers, interface accessors, receivers, and computed keys ([#717](https://github.com/sebastian-software/ardo/issues/717)) ([40da7c7](https://github.com/sebastian-software/ardo/commit/40da7c70f5ed540b6c6dd6ccc59e3f4fb3513dd3))
* report unknown nested config keys with a did-you-mean hint ([#708](https://github.com/sebastian-software/ardo/issues/708)) ([ebe5f90](https://github.com/sebastian-software/ardo/commit/ebe5f905fb47316d4ea434859de3c9142442a37e)), closes [#616](https://github.com/sebastian-software/ardo/issues/616)
* resolve API type links by declaration instead of first name ([#730](https://github.com/sebastian-software/ardo/issues/730)) ([37bed0d](https://github.com/sebastian-software/ardo/commit/37bed0d8e59e93d51fac23cce4c433a695c91e1c))
* resolve local $ref parameters, request bodies, and responses in OpenAPI pages ([#700](https://github.com/sebastian-software/ardo/issues/700)) ([16dfdc6](https://github.com/sebastian-software/ardo/commit/16dfdc68ba1f19a2059b4a09380e430714634a12))
* share one outdent and the build's frontmatter reader ([#766](https://github.com/sebastian-software/ardo/issues/766)) ([2ebd91a](https://github.com/sebastian-software/ardo/commit/2ebd91a5abe19fef07aa5549a13d23a39a5e7f7a)), closes [#676](https://github.com/sebastian-software/ardo/issues/676)
* share URL, path, and edit-link helpers ([#773](https://github.com/sebastian-software/ardo/issues/773)) ([4b048e3](https://github.com/sebastian-software/ardo/commit/4b048e3a27584a218557b58b244da78a2ddffe82)), closes [#676](https://github.com/sebastian-software/ardo/issues/676)
* skip API generation in ardo preview ([#692](https://github.com/sebastian-software/ardo/issues/692)) ([e924b0c](https://github.com/sebastian-software/ardo/commit/e924b0c0933af1b923a646f331af7eb1bd143a63))
* stop nesting body links inside linked cards ([#753](https://github.com/sebastian-software/ardo/issues/753)) ([9e4f78c](https://github.com/sebastian-software/ardo/commit/9e4f78c5e07e7747c9849db921c8373f8df57809))
* translate the error page, feature links, and code-group tabs ([#744](https://github.com/sebastian-software/ardo/issues/744)) ([dc31023](https://github.com/sebastian-software/ardo/commit/dc3102307b3845213a129b078e31f26b39e12376))
* treat index routes under dynamic folders as dynamic ([#702](https://github.com/sebastian-software/ardo/issues/702)) ([cb3ca5a](https://github.com/sebastian-software/ardo/commit/cb3ca5a8c8bad5ddc4d305e13b1599b5fd479080))
* type Ardo's internal virtual modules instead of falling back to any ([#762](https://github.com/sebastian-software/ardo/issues/762)) ([33a11fc](https://github.com/sebastian-software/ardo/commit/33a11fc79756eea26fc4db90d0d2fa1c97aa04e4)), closes [#614](https://github.com/sebastian-software/ardo/issues/614)
* type the frontmatter banner as string or object and fill reference gaps ([#738](https://github.com/sebastian-software/ardo/issues/738)) ([2c956eb](https://github.com/sebastian-software/ardo/commit/2c956eb970d890b6b4c324cf2d45c6d908cade33))
* unblock main CI: entry-client budget and keyboard-scrollable tables ([#757](https://github.com/sebastian-software/ardo/issues/757)) ([47f1011](https://github.com/sebastian-software/ardo/commit/47f10111b2cb2286205b2ebec41fc3e3450d0a76))
* warn about draft frontmatter on regular pages ([#701](https://github.com/sebastian-software/ardo/issues/701)) ([d5959b8](https://github.com/sebastian-software/ardo/commit/d5959b8fe23222ec525b6c472f965e3a2cb2ea3e))
* warn about GPS data in passed-through animated images ([#745](https://github.com/sebastian-software/ardo/issues/745)) ([49a87f5](https://github.com/sebastian-software/ardo/commit/49a87f5690aa41caef7cad6878666a0f209c546f))
* warn about wrapped sidebars and read nested sidebar labels ([#777](https://github.com/sebastian-software/ardo/issues/777)) ([d856b55](https://github.com/sebastian-software/ardo/commit/d856b559a67251d36894575f1f5650e53e0602c2)), closes [#615](https://github.com/sebastian-software/ardo/issues/615)


### Performance

* build the search index in slices and debounce typed queries ([#772](https://github.com/sebastian-software/ardo/issues/772)) ([4451abf](https://github.com/sebastian-software/ardo/commit/4451abfc2e1c945da22377e81fd9524937cd7303))
* cache compiled routes without local images when images are configured ([#740](https://github.com/sebastian-software/ardo/issues/740)) ([bda62fa](https://github.com/sebastian-software/ardo/commit/bda62fa1cdfe9b1cbc9331fe3385da7384c00eb4)), closes [#630](https://github.com/sebastian-software/ardo/issues/630)
* cap stored search excerpts at 1,000 characters ([#750](https://github.com/sebastian-software/ardo/issues/750)) ([337d4e5](https://github.com/sebastian-software/ardo/commit/337d4e54e3edc6c08d332503fdd5a37e84c7cced)), closes [#658](https://github.com/sebastian-software/ardo/issues/658)
* load each section's generated sidebar with its pages ([#770](https://github.com/sebastian-software/ardo/issues/770)) ([188791a](https://github.com/sebastian-software/ardo/commit/188791a328bebabe9b2b58c8061b117705dde290))
* load sharp only when an image is processed ([#714](https://github.com/sebastian-software/ardo/issues/714)) ([e094617](https://github.com/sebastian-software/ardo/commit/e0946174d0836f04ad1f3f0b1f68d6bba6b648ec)), closes [#680](https://github.com/sebastian-software/ardo/issues/680)
* read Git page dates once per build, asynchronously ([#754](https://github.com/sebastian-software/ardo/issues/754)) ([2998c56](https://github.com/sebastian-software/ardo/commit/2998c567a270474e49af147c75c0d5c848cca088)), closes [#660](https://github.com/sebastian-software/ardo/issues/660)
* render each llms page body once and build link maps per locale ([#748](https://github.com/sebastian-software/ardo/issues/748)) ([cf846d5](https://github.com/sebastian-software/ardo/commit/cf846d505fbc5a7aa1bee7d560800e7f45d0ba36)), closes [#633](https://github.com/sebastian-software/ardo/issues/633)
* scan routes once per build and keep search indexes out of the server bundle ([#747](https://github.com/sebastian-software/ardo/issues/747)) ([d784441](https://github.com/sebastian-software/ardo/commit/d7844416781cd046b6e9861eae0315a315372d88)), closes [#629](https://github.com/sebastian-software/ardo/issues/629)
* update only changed content-source routes and sidebars in dev ([#769](https://github.com/sebastian-software/ardo/issues/769)) ([5da849f](https://github.com/sebastian-software/ardo/commit/5da849f9f5ac47e388a08b495a9df5b95307c602))


### Code Refactoring

* keep config and llms-text under the line limit ([#755](https://github.com/sebastian-software/ardo/issues/755)) ([5e6417c](https://github.com/sebastian-software/ardo/commit/5e6417c4178a429e013a3f160bee77ba7163d1e1))
* remove dead modules, exports, and styles ([#749](https://github.com/sebastian-software/ardo/issues/749)) ([bd14606](https://github.com/sebastian-software/ardo/commit/bd1460651f401be4bc33d8a8c3fa04ec74b0403f)), closes [#677](https://github.com/sebastian-software/ardo/issues/677)


### Documentation

* add a CLI reference for every ardo command and option ([#746](https://github.com/sebastian-software/ardo/issues/746)) ([7833b83](https://github.com/sebastian-software/ardo/commit/7833b8392b0cd48994e0e5d804a2b2c0ca95406d))
* explain that markdown.anchor: false removes heading ids ([#731](https://github.com/sebastian-software/ardo/issues/731)) ([cdcf263](https://github.com/sebastian-software/ardo/commit/cdcf26325a179ed182b689b84348ca6e0c8937c5))
* link READMEs and the skill to pages that resolve without a redirect ([#711](https://github.com/sebastian-software/ardo/issues/711)) ([92af89b](https://github.com/sebastian-software/ardo/commit/92af89bc648778e60651db4d1e1cd14b83dd5ce7))


### CI/CD

* run unit tests on macOS ([#767](https://github.com/sebastian-software/ardo/issues/767)) ([7208850](https://github.com/sebastian-software/ardo/commit/72088509df61c71961f2d8918392659c28d36ccb))


### Tests

* raise coverage thresholds and cover the whole package ([#705](https://github.com/sebastian-software/ardo/issues/705)) ([3f74743](https://github.com/sebastian-software/ardo/commit/3f74743f31f3ad3599aafaa7943a64df1ccc17d0)), closes [#662](https://github.com/sebastian-software/ardo/issues/662)
* retry temp directory cleanup after Vite servers close ([#690](https://github.com/sebastian-software/ardo/issues/690)) ([340cd65](https://github.com/sebastian-software/ardo/commit/340cd6536dfc18d29e1c2bedd9616f5c2a44d689)), closes [#667](https://github.com/sebastian-software/ardo/issues/667)
* run the sidebar scan-error test as root ([#693](https://github.com/sebastian-software/ardo/issues/693)) ([d212d35](https://github.com/sebastian-software/ardo/commit/d212d35764777cf4d41470198b062adb79502b91)), closes [#664](https://github.com/sebastian-software/ardo/issues/664)


### Miscellaneous

* release 6.11.0 ([#760](https://github.com/sebastian-software/ardo/issues/760)) ([f836dff](https://github.com/sebastian-software/ardo/commit/f836dffa08fbd3c4e9b8477fc2cc9a041d99b35c))

## [6.10.1](https://github.com/sebastian-software/ardo/compare/ardo-v6.10.0...ardo-v6.10.1) (2026-12-09)


### Bug Fixes

* require Ferrolink 0.2.4 and update Palamedes ([#602](https://github.com/sebastian-software/ardo/issues/602)) ([e41af06](https://github.com/sebastian-software/ardo/commit/e41af062e7274bc7ee9f1dc199d8b3291b8c6974))

## [6.10.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.9.1...ardo-v6.10.0) (2026-12-08)


### Features

* let a custom shell read its page ([#596](https://github.com/sebastian-software/ardo/issues/596)) ([a895a86](https://github.com/sebastian-software/ardo/commit/a895a86550bb89b4b33e7d8197d2e9116ad3f4ac))
* prefetch navigation and preview responsive images ([#579](https://github.com/sebastian-software/ardo/issues/579)) ([ca1da4e](https://github.com/sebastian-software/ardo/commit/ca1da4e09ea9d34eca1d06daac7cbdd13d0aaa2a))


### Bug Fixes

* **deps:** update build and typescript ([#585](https://github.com/sebastian-software/ardo/issues/585)) ([2388369](https://github.com/sebastian-software/ardo/commit/23883690a50c0505e4360e95217ff85ebc98ca83))
* **deps:** update build and typescript ([#600](https://github.com/sebastian-software/ardo/issues/600)) ([cf4e5f4](https://github.com/sebastian-software/ardo/commit/cf4e5f434cb603c54f105b153a681024b1c9bf01))
* **deps:** update content and media ([#591](https://github.com/sebastian-software/ardo/issues/591)) ([2dba18f](https://github.com/sebastian-software/ardo/commit/2dba18fbdc65ea0aba13a5d30723dbb9bfd172e8))
* **deps:** update dependency @sebastian-software/app-tracking to ^0.8.0 ([#592](https://github.com/sebastian-software/ardo/issues/592)) ([4cccaee](https://github.com/sebastian-software/ardo/commit/4cccaeeef802b328dcfcc91de17ec4599098d4f3))
* harden generated docs and route output paths ([#593](https://github.com/sebastian-software/ardo/issues/593)) ([859cfef](https://github.com/sebastian-software/ardo/commit/859cfefba37c562f9174350cea36052714a60b94))
* keep oxc-transform-react within plugin-react's peer range ([#595](https://github.com/sebastian-software/ardo/issues/595)) ([772f88b](https://github.com/sebastian-software/ardo/commit/772f88bfb557808906f3651e970f96fa1f16661d))
* keep the lint budget after the oxlint update ([#594](https://github.com/sebastian-software/ardo/issues/594)) ([a41a1d8](https://github.com/sebastian-software/ardo/commit/a41a1d87c0b1c017f89e450ccf0af0ae216043b8))
* resolve imports from nested docs packages ([#582](https://github.com/sebastian-software/ardo/issues/582)) ([92237cb](https://github.com/sebastian-software/ardo/commit/92237cb1699827e9f9e06f80920daa1974b8f53f))

## [6.9.1](https://github.com/sebastian-software/ardo/compare/ardo-v6.9.0...ardo-v6.9.1) (2026-11-23)


### Bug Fixes

* correct search, sidebar, outline, copy, focus, and theme interactions ([#564](https://github.com/sebastian-software/ardo/issues/564)) ([8d9c446](https://github.com/sebastian-software/ardo/commit/8d9c44699d063eb7807196bc5183dc4e3940ed73))
* generate OpenAPI TRACE reference pages ([#577](https://github.com/sebastian-software/ardo/issues/577)) ([b6ea801](https://github.com/sebastian-software/ardo/commit/b6ea801a80cb37c0b71bfdcdb801adc55b936c17))
* honour prev, next, and outline in page frontmatter ([#563](https://github.com/sebastian-software/ardo/issues/563)) ([a6a9245](https://github.com/sebastian-software/ardo/commit/a6a9245dddd88c4f985afde12ed534add4cf1526))
* inherit OpenAPI path parameters in operation pages ([#574](https://github.com/sebastian-software/ardo/issues/574)) ([ca3b808](https://github.com/sebastian-software/ardo/commit/ca3b808cee7fe3fe0bb72897181749f418849b30))
* keep build outputs, dev routing, and page dates consistent with the built site ([#566](https://github.com/sebastian-software/ardo/issues/566)) ([34f4c63](https://github.com/sebastian-software/ardo/commit/34f4c63a45777c41206849799b976df922fe298f))
* keep generated sidebars in line with routes and report scan errors ([#558](https://github.com/sebastian-software/ardo/issues/558)) ([b1331f2](https://github.com/sebastian-software/ardo/commit/b1331f2e9f53f96168cfe5243b6b0e8e2fbd111d))
* keep inactive tab panels in the HTML and make code-group tabs keyboard accessible ([#567](https://github.com/sebastian-software/ardo/issues/567)) ([5541d27](https://github.com/sebastian-software/ardo/commit/5541d2760301d1a29072cb146eac23ff543dcbca))
* reject mistyped frontmatter and link check levels in the config ([#560](https://github.com/sebastian-software/ardo/issues/560)) ([c652c92](https://github.com/sebastian-software/ardo/commit/c652c923e200565ddcb4662b8554cfc711d47c9c))
* render OpenAPI spec text literally and keep operations with colliding slugs ([#561](https://github.com/sebastian-software/ardo/issues/561)) ([76c636c](https://github.com/sebastian-software/ardo/commit/76c636c78f9cf4d89e632cc8974d79a500e37e51))
* scroll docs pages with the keyboard and keep the position on reload ([#565](https://github.com/sebastian-software/ardo/issues/565)) ([f4eea49](https://github.com/sebastian-software/ardo/commit/f4eea490af952dbaefc05e0ae19c7e875d23e6ae))
* search full documentation sections ([#576](https://github.com/sebastian-software/ardo/issues/576)) ([7db877a](https://github.com/sebastian-software/ardo/commit/7db877a48ccd74232ab128ed3d34488730cf7d1e))
* skip sitemap when site URL is missing ([#575](https://github.com/sebastian-software/ardo/issues/575)) ([a765eff](https://github.com/sebastian-software/ardo/commit/a765eff4665ab1ca8c3582bb0bc49dfca747cd12))
* sort posts and version redirects independently of the build machine and align the docs with the vite option ([#569](https://github.com/sebastian-software/ardo/issues/569)) ([123375a](https://github.com/sebastian-software/ardo/commit/123375a6e1cf951bfe9e02d5d5d3b60dc2c3a93b))
* survive blocked storage, classify links by scheme, and align the update check flag ([#559](https://github.com/sebastian-software/ardo/issues/559)) ([5cd63dd](https://github.com/sebastian-software/ardo/commit/5cd63dd063b905f0503a739c7946522d14def282))
* warn about a failed Mermaid diagram on every build instead of caching the fallback ([#557](https://github.com/sebastian-software/ardo/issues/557)) ([41574a7](https://github.com/sebastian-software/ardo/commit/41574a7dc52aba2871cacef310eaceb9f303185b))


### Documentation

* describe the vite option, build time precedence, and CLI environment variables as implemented ([#562](https://github.com/sebastian-software/ardo/issues/562)) ([b2d8363](https://github.com/sebastian-software/ardo/commit/b2d8363501c1b92fd76096eecb4faa4e230eb741))

## [6.9.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.8.0...ardo-v6.9.0) (2026-11-12)


### Features

* add BlogPosting structured data to publication posts ([#556](https://github.com/sebastian-software/ardo/issues/556)) ([d2ebd41](https://github.com/sebastian-software/ardo/commit/d2ebd412ba741eb47ab51b3cdc6a4096dc2f60ec)), closes [#555](https://github.com/sebastian-software/ardo/issues/555)


### Bug Fixes

* accept oxc-parser 0.158 for API documentation ([#552](https://github.com/sebastian-software/ardo/issues/552)) ([aa34e2e](https://github.com/sebastian-software/ardo/commit/aa34e2ef518f3f7628ed796b5d14e35bd1d65efc))
* give Tabs and code groups one compact tab style and trim card spacing ([#547](https://github.com/sebastian-software/ardo/issues/547)) ([0246bc9](https://github.com/sebastian-software/ardo/commit/0246bc9551178c9584038fa7c384d6505c0c9a46))
* keep other builds' cache entries and share image renditions across languages ([#549](https://github.com/sebastian-software/ardo/issues/549)) ([91e5f8e](https://github.com/sebastian-software/ardo/commit/91e5f8edfa014f19254a24a748fb4fe653f7d6c2))
* resolve Ardo's React without Vite's deprecated alias customResolver ([#550](https://github.com/sebastian-software/ardo/issues/550)) ([97d9809](https://github.com/sebastian-software/ardo/commit/97d980955987d83803574520ab9ad0920cd71da3)), closes [#398](https://github.com/sebastian-software/ardo/issues/398)


### Performance

* drop Base UI and two unused dependencies (151 → 122 packages) ([#546](https://github.com/sebastian-software/ardo/issues/546)) ([93b2144](https://github.com/sebastian-software/ardo/commit/93b2144ebbe87c611a1c8d76d9fb0f0c17d1cf2d))

## [6.8.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.7.0...ardo-v6.8.0) (2026-11-11)


### Features

* let posts share a prepared ogImage instead of the cover ([#538](https://github.com/sebastian-software/ardo/issues/538)) ([d169167](https://github.com/sebastian-software/ardo/commit/d16916733f8521620a63fb374998e0b92a974885))


### Bug Fixes

* accept Ferrigura 0.7 for Mermaid diagrams ([#536](https://github.com/sebastian-software/ardo/issues/536)) ([d2912bd](https://github.com/sebastian-software/ardo/commit/d2912bdc2d44e9e11e1f58b3a751db9a4aaa226d))
* activate project plugins and type Markdown component overrides ([#543](https://github.com/sebastian-software/ardo/issues/543)) ([fa91c76](https://github.com/sebastian-software/ardo/commit/fa91c76a1360726975915fb57da7e8d54cc21b6d))
* adopt Ferromark 4.1 for Markdown rendering ([#544](https://github.com/sebastian-software/ardo/issues/544)) ([bce575e](https://github.com/sebastian-software/ardo/commit/bce575ecbb7609683b19f9d56752307877e32351))


### Performance

* cache per-file build work, cutting warm image-heavy builds from 44 s to 1.3 s ([#542](https://github.com/sebastian-software/ardo/issues/542)) ([228ca57](https://github.com/sebastian-software/ardo/commit/228ca5735a2e9b86ca148ca52d283f7085b424ce))
* resolve the build config once instead of per environment ([#541](https://github.com/sebastian-software/ardo/issues/541)) ([28c53b4](https://github.com/sebastian-software/ardo/commit/28c53b43ed6fa24510888ef42c3fb552ab9fbb7d)), closes [#540](https://github.com/sebastian-software/ardo/issues/540)

## [6.7.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.6.0...ardo-v6.7.0) (2026-11-10)


### Features

* support shared workspace sources in Ardo projects ([#534](https://github.com/sebastian-software/ardo/issues/534)) ([7357972](https://github.com/sebastian-software/ardo/commit/73579720268b6f5b527a727fc119f9df2afe2858))


### Bug Fixes

* update oxc-parser to 0.157.0 ([#520](https://github.com/sebastian-software/ardo/issues/520)) ([4f1b208](https://github.com/sebastian-software/ardo/commit/4f1b208df630ff017aab8024f3a1ec355cfcbf1a))
* update oxlint and use TypeError for invalid inputs ([#522](https://github.com/sebastian-software/ardo/issues/522)) ([81ba998](https://github.com/sebastian-software/ardo/commit/81ba99893fd2e6317f26b1401caaf52b7f5a50e0))

## [6.6.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.5.0...ardo-v6.6.0) (2026-11-10)


### Features

* add a compare slider component ([#514](https://github.com/sebastian-software/ardo/issues/514)) ([1edc90f](https://github.com/sebastian-software/ardo/commit/1edc90f476d3c158101a4135889fbfc5b04ddabe))
* recover from client loading and render failures ([#525](https://github.com/sebastian-software/ardo/issues/525)) ([ea5e7e8](https://github.com/sebastian-software/ardo/commit/ea5e7e858138a055d1298077f77295e7bec6ca15))
* share image providers across posts and pages ([#528](https://github.com/sebastian-software/ardo/issues/528)) ([190f221](https://github.com/sebastian-software/ardo/commit/190f2219c1a4a0b6b720b9ee88a1d5d2855b8218))
* warn about GPS data in provider originals ([#529](https://github.com/sebastian-software/ardo/issues/529)) ([15c6f31](https://github.com/sebastian-software/ardo/commit/15c6f315d469c852c5f0fd677f8b3fb6d75700b5)), closes [#504](https://github.com/sebastian-software/ardo/issues/504)


### Bug Fixes

* expose literal choices in indexed API aliases ([#531](https://github.com/sebastian-software/ardo/issues/531)) ([0b89761](https://github.com/sebastian-software/ardo/commit/0b89761494e44bfad9715771be83bb7a718684bf))
* require Ferrolink 0.2.2 for static link checks ([#532](https://github.com/sebastian-software/ardo/issues/532)) ([62c5e97](https://github.com/sebastian-software/ardo/commit/62c5e97ecd7ece082625ea9d5121ed88a7ce66d6))

## [6.5.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.4.1...ardo-v6.5.0) (2026-11-09)


### Features

* render Mermaid diagrams to static SVG ([#510](https://github.com/sebastian-software/ardo/issues/510)) ([8f465ed](https://github.com/sebastian-software/ardo/commit/8f465ede49749504ffab7fa7235eb4775fc46207)), closes [#472](https://github.com/sebastian-software/ardo/issues/472)


### Bug Fixes

* follow Ardo's theme in Mermaid diagrams through color-scheme ([#515](https://github.com/sebastian-software/ardo/issues/515)) ([9539c8f](https://github.com/sebastian-software/ardo/commit/9539c8fb0d87aae8f23823d8828b92152ef9aa9e))

## [6.4.1](https://github.com/sebastian-software/ardo/compare/ardo-v6.4.0...ardo-v6.4.1) (2026-11-08)


### Bug Fixes

* spell generated root redirect targets with the trailingSlash setting ([#511](https://github.com/sebastian-software/ardo/issues/511)) ([b220e89](https://github.com/sebastian-software/ardo/commit/b220e890937ee3b3b3df8390761d38fe6f69ca23))

## [6.4.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.3.0...ardo-v6.4.0) (2026-11-08)


### Features

* add ardo add for agent recipes ([#489](https://github.com/sebastian-software/ardo/issues/489)) ([dd251fc](https://github.com/sebastian-software/ardo/commit/dd251fc6e3be6688a52a7c8ed2c67876946b11f6)), closes [#475](https://github.com/sebastian-software/ardo/issues/475)
* add ardo check and ardo lint commands ([#491](https://github.com/sebastian-software/ardo/issues/491)) ([3b7b206](https://github.com/sebastian-software/ardo/commit/3b7b20663bffd65a4f4fc820fad737381170272d)), closes [#470](https://github.com/sebastian-software/ardo/issues/470)
* add copy and view-as-Markdown page actions ([0538207](https://github.com/sebastian-software/ardo/commit/053820735fd76a1a11f94483c021b78838346f51))
* add file tree, package manager, and embed components ([48408fc](https://github.com/sebastian-software/ardo/commit/48408fcee83ca855ce3e7076d4a61f80530cde4e))
* add JSON-LD structured data to Markdown pages ([0b522cd](https://github.com/sebastian-software/ardo/commit/0b522cd37a5a9c86b8c0d26b67df363993a38972))
* add the Banner component ([#490](https://github.com/sebastian-software/ardo/issues/490)) ([b08852e](https://github.com/sebastian-software/ardo/commit/b08852e74aabf244b31556ed4657b95b2f8498e0)), closes [#469](https://github.com/sebastian-software/ardo/issues/469)
* add view transitions and speculation rules ([#493](https://github.com/sebastian-software/ardo/issues/493)) ([d8e583e](https://github.com/sebastian-software/ardo/commit/d8e583e10cc78e4c5dcba0abb35761483e84d21b))
* expose site search as a WebMCP tool ([4cb0325](https://github.com/sebastian-software/ardo/commit/4cb0325b6ab4c8c7e1d49005dfd71de95c7fe0d5))
* honour a configured buildTime as the pinned build moment ([f91c318](https://github.com/sebastian-software/ardo/commit/f91c3186bf54065d10b4837458bcfb62c60c31d8)), closes [#502](https://github.com/sebastian-software/ardo/issues/502)
* keep the route table out of the client entry ([#508](https://github.com/sebastian-software/ardo/issues/508)) ([c0cd15c](https://github.com/sebastian-software/ardo/commit/c0cd15c174752af725347ef976c1c93d4eb606f6))
* let custom sites control publication pages, URLs, feeds, and tags ([#506](https://github.com/sebastian-software/ardo/issues/506)) ([f4fa2a8](https://github.com/sebastian-software/ardo/commit/f4fa2a88a0754a293a94dfd1e671609b07a310c7))
* publish a Markdown version of every page ([1888477](https://github.com/sebastian-software/ardo/commit/18884776117a86619f5fdb203cb9d3242043d262))
* publish agent discovery files ([7112100](https://github.com/sebastian-software/ardo/commit/711210066b650d41aa3f15d56285087c1d840ee4))
* publish Agent Skills from the docs site ([ed2a4c7](https://github.com/sebastian-software/ardo/commit/ed2a4c763b1e81833bd2916adbce5d65a02e7cfa))


### Bug Fixes

* honour a configured buildHash instead of always detecting Git ([#507](https://github.com/sebastian-software/ardo/issues/507)) ([558f44e](https://github.com/sebastian-software/ardo/commit/558f44e18ee0027db8257786f348da1d7c9c2bed))
* pin the page rail to the right edge and align callouts ([#487](https://github.com/sebastian-software/ardo/issues/487)) ([d2667a0](https://github.com/sebastian-software/ardo/commit/d2667a013f37317d7e96de0d5fad5ca59d0e3c73))
* spell llms page URLs with the trailingSlash setting ([#509](https://github.com/sebastian-software/ardo/issues/509)) ([0371386](https://github.com/sebastian-software/ardo/commit/03713868af9a17eea68873a16130510895530482))

## [6.3.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.2.0...ardo-v6.3.0) (2026-11-03)


### Features

* use full-width shells with bounded content ([b9f4c7c](https://github.com/sebastian-software/ardo/commit/b9f4c7c121049d0593eb54f6cb4df379625b3970))

## [6.2.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.1.2...ardo-v6.2.0) (2026-11-02)


### Features

* adapt the shared page frame for desktop docs ([7b68c09](https://github.com/sebastian-software/ardo/commit/7b68c0963a5da559b9060f7f4347dd293df4d2d1))
* share a page frame across layouts ([82710f4](https://github.com/sebastian-software/ardo/commit/82710f4b384a025b52f63210195f120842aa8edd))


### Bug Fixes

* remove doubled code block indentation ([51df4f4](https://github.com/sebastian-software/ardo/commit/51df4f4ee4e5f72b8703795724bd428c9b4208ad))

## [6.1.2](https://github.com/sebastian-software/ardo/compare/ardo-v6.1.1...ardo-v6.1.2) (2026-11-02)


### Tests

* include recovered search focus fix ([f71526e](https://github.com/sebastian-software/ardo/commit/f71526ed4462f1b2bee3850bea3f9ff8b86dcd95))
* include recovered search focus fix ([1052fc6](https://github.com/sebastian-software/ardo/commit/1052fc68812926e1f977237b1dee66d4f6c17456))
* wait for recovered search focus ([8f8085f](https://github.com/sebastian-software/ardo/commit/8f8085f0f8cde7cd10f8f35eef552d17178b5251))

## [6.1.1](https://github.com/sebastian-software/ardo/compare/ardo-v6.1.0...ardo-v6.1.1) (2026-11-02)


### Bug Fixes

* improve mobile news navigation and language controls ([4669743](https://github.com/sebastian-software/ardo/commit/4669743c16c9a4818b31d909d9740002a575a727))
* improve navigation semantics and mobile reflow ([cb4ad2e](https://github.com/sebastian-software/ardo/commit/cb4ad2ecc15735e0f770deb5455687e095aff4a3))
* keep long card text within responsive columns ([878a8a0](https://github.com/sebastian-software/ardo/commit/878a8a0019112e523e5bc5ed2cf2e8c6c2f00dd4))
* keep mobile navigation and syntax comments readable ([8c70526](https://github.com/sebastian-software/ardo/commit/8c705261b9493c38b926b031329ddca7c36f5937))


### Documentation

* launch the news area with v6 and v6.1 release posts ([#444](https://github.com/sebastian-software/ardo/issues/444)) ([e71a9fe](https://github.com/sebastian-software/ardo/commit/e71a9fef063fdef4c6beac7566a29b47cd91439b))

## [6.1.0](https://github.com/sebastian-software/ardo/compare/ardo-v6.0.0...ardo-v6.1.0) (2026-11-01)


### Features

* add MDX publications with responsive images and scoped versioning ([#442](https://github.com/sebastian-software/ardo/issues/442)) ([4b9aa62](https://github.com/sebastian-software/ardo/commit/4b9aa62fe2e097373450dcfb32693d0c23b77b4f))
* integrate app-tracking with the Ardo CLI ([#440](https://github.com/sebastian-software/ardo/issues/440)) ([c4a7c54](https://github.com/sebastian-software/ardo/commit/c4a7c549816034f868870d74efd485300be75922))
* serve publication images as AVIF with a JPEG fallback ([#443](https://github.com/sebastian-software/ardo/issues/443)) ([30de14b](https://github.com/sebastian-software/ardo/commit/30de14ba055841b54099c81495bc4549a7883f85))

## [6.0.0](https://github.com/sebastian-software/ardo/compare/ardo-v5.0.0...ardo-v6.0.0) (2026-10-29)


### ⚠ BREAKING CHANGES

* brand, icons.source, applyBrandTheme, and createTheme are removed; pass theme, logo, and icon to ArdoRoot instead. ArdoRootLayout's theme and favicon props are now colorScheme and icon. The brandLight, accentLight, accentDark, accentSubtle, bgAlt, and sidebarBorder tokens are removed.
* a props type named after its component, such as `ButtonProps` for `Button`, no longer gets its own API page when the component page lists all of its props. Links to it lead to the component's props.
* frontmatter `layout` accepts `bare` and `default`. `doc`, `home`, and `page` never changed the rendering and now report an invalid-value warning.
* githubPages and detectGitHubBasename are removed; set base: "/repo/" for a GitHub Pages project site. defineConfig and loadConfig from the package root and the ardo/press.css alias are removed; use defineArdoConfig from ardo/config and ardo/ui/styles.css.
* ArdoRoot without an ArdoSidebar child renders a generated sidebar; pass sidebar={false} for a site without one. Ardo loads its stylesheet for every site, so an explicit ardo/ui/styles.css import is optional.
* githubPages and detectGitHubBasename are removed; set base: "/repo/" for a GitHub Pages project site. defineConfig and loadConfig from the package root and the ardo/press.css alias are removed; use defineArdoConfig from ardo/config and ardo/ui/styles.css.
* ardo/icons no longer re-exports Lucide. Use the documented Core exports, including Code instead of Code2, or install and register another icon library directly.
* React Router is gone. Delete `react-router.config.ts`, `app/entry.server.tsx`, `app/entry.client.tsx`, and `app/routes.ts`. The `ardo/router`, `ardo/router/dom`, `ardo/router/routes`, and `ardo/entry.server` exports, the `ReactRouterConfig` type, `withArdoGitHubPages`, `withArdoVersioning`, and `ardoRoutesPlugin` are removed. Route loaders and actions are not supported. Link props that took React Router's `To` take a string. Navigation between pages loads a new document.
* ardo/ui no longer exports ArdoMermaid or ArdoMermaidProps, and mermaid code fences render as code blocks instead of diagrams. Ardo no longer has an optional mermaid peer dependency, so projects can uninstall mermaid.
* Ardo owns React, React DOM, and Vite. Node.js 22.22 or newer is required. Use ardo/react, the ardo/react-dom entry points, and jsxImportSource: "ardo" without direct framework dependencies. Ardo 6 removes the router exports; follow the upgrade guide for ArdoLink and the static build.
* Documentation app imports must come from its own declared and installed dependency tree. Keep embedded component source inside the docs package or install a published dependency.
* replace create-ardo with versioned agent onboarding
* Remove typedoc configuration, TypeDocConfig, ardo/typedoc, ardo/typedoc/components, and the retired scaffold flags. Configure api and install the optional native TypeScript compiler and OXC parser. For new projects, follow the versioned Agent Instructions and Basic example. See the TypeDoc migration guide.

### Features

* accept custom header and footer on ArdoRoot ([d052957](https://github.com/sebastian-software/ardo/commit/d0529577171531d5175a5f533936fd6417dc411f))
* add chroma multipliers and check theme contrast ([92930e0](https://github.com/sebastian-software/ardo/commit/92930e07e0e51c770a5668e9f03a6d2007e434a7))
* add native API documentation alongside TypeDoc ([#330](https://github.com/sebastian-software/ardo/issues/330)) ([9acec7b](https://github.com/sebastian-software/ardo/commit/9acec7bf88bc5c0160e1e77ded1bc2083db0ff59))
* add Streamline Core Line chrome icons ([555efce](https://github.com/sebastian-software/ardo/commit/555efce095a7b485239fed135918a9f60c9dcf1b))
* build static sites without React Router ([0dc271a](https://github.com/sebastian-software/ardo/commit/0dc271ad6cf766b921ffe910d4f3ca3756505444))
* check build links with ferrolink ([#418](https://github.com/sebastian-software/ardo/issues/418)) ([04b7561](https://github.com/sebastian-software/ardo/commit/04b756110c4626762e73b918c699444f5da16e97))
* check internal links in the build output ([a9b1bef](https://github.com/sebastian-software/ardo/commit/a9b1bef9260d3495116f439e238e317370973c67))
* compile MDX modules with prepared Ferromark documents ([#326](https://github.com/sebastian-software/ardo/issues/326)) ([30f2ea1](https://github.com/sebastian-software/ardo/commit/30f2ea11431c735186c01d8fe818abc988d444e2))
* compile MDX routes with Ferromark's module output ([6c527f5](https://github.com/sebastian-software/ardo/commit/6c527f5835e9d54803362bf0428b1a09d5f34506)), closes [#325](https://github.com/sebastian-software/ardo/issues/325)
* compile project components with React Compiler ([ca934f2](https://github.com/sebastian-software/ardo/commit/ca934f200e482de969f5e45a8778181f0c16d147))
* compile project components with React Compiler ([9ef0636](https://github.com/sebastian-software/ardo/commit/9ef063621120bb3bb8b3e8d5dc549e1571106e72)), closes [#386](https://github.com/sebastian-software/ardo/issues/386)
* configure the base path with base only ([4f6c22d](https://github.com/sebastian-software/ardo/commit/4f6c22d1abd52bae14dbfa0b2d1916028cc03560))
* fit the header to the page and adapt search to the layout ([b6396cf](https://github.com/sebastian-software/ardo/commit/b6396cf9b1ee737df4e617d19c809b7ee8b952cf))
* hand the build link check to ferrolink ([01571b3](https://github.com/sebastian-software/ardo/commit/01571b386bfc44251fa8ae192acfa9ee9f318d7b))
* keep the header to menu, logo and search on narrow screens ([#391](https://github.com/sebastian-software/ardo/issues/391)) ([78da041](https://github.com/sebastian-software/ardo/commit/78da0417349fb1317482491a212af9293e7f586c))
* make ArdoRoot a complete site on its own ([5b499a9](https://github.com/sebastian-software/ardo/commit/5b499a977017e0c55524ea33eeb424fbb3ebd0ba))
* make root.tsx optional and smooth small DX edges ([#425](https://github.com/sebastian-software/ardo/issues/425)) ([85abba0](https://github.com/sebastian-software/ardo/commit/85abba0638b6b3c51083094866b365dd203886df))
* make the V6 docs a four-language Palamedes example ([#424](https://github.com/sebastian-software/ardo/issues/424)) ([4172c54](https://github.com/sebastian-software/ardo/commit/4172c5407b8a502d9d57057cded0c1a79e50d0a6))
* manage React and Vite through Ardo ([cb8bb06](https://github.com/sebastian-software/ardo/commit/cb8bb06446f31ad3f412237fbb1bc5c9cdb43c6f))
* move to TypeScript 7.1 and drop the TypeDoc oracle ([793a7be](https://github.com/sebastian-software/ardo/commit/793a7be2c327074e6de30853827af489e7f52532))
* order the llms exports like the sidebar ([#415](https://github.com/sebastian-software/ardo/issues/415)) ([e566d50](https://github.com/sebastian-software/ardo/commit/e566d506279961cbaec41dbb5060d7e7eb8298b5))
* remove built-in Mermaid diagram rendering ([d3c4892](https://github.com/sebastian-software/ardo/commit/d3c4892fc76b13ba21d080ab9570cf74138386b1))
* render API pages the way React developers read them ([#414](https://github.com/sebastian-software/ardo/issues/414)) ([b91d5dd](https://github.com/sebastian-software/ardo/commit/b91d5ddc5e9b10a9c7e5bd0079456faea0da2c4f))
* replace create-ardo with versioned agent onboarding ([4f0de6d](https://github.com/sebastian-software/ardo/commit/4f0de6d8b14027c0ea3b25012c1f4520d9c80de3))
* replace Lucide with 50 built-in Core icons ([#385](https://github.com/sebastian-software/ardo/issues/385)) ([f725c83](https://github.com/sebastian-software/ardo/commit/f725c833323b80f6c2ff5d73d5577f62572817f3))
* replace the line-art owl with the new Ardo owl ([3187968](https://github.com/sebastian-software/ardo/commit/31879686b89ad4ff07038cf6cab49e47b6a4ae62))
* replace the sidebar rail with vertical section tabs ([#343](https://github.com/sebastian-software/ardo/issues/343)) ([f552231](https://github.com/sebastian-software/ardo/commit/f55223169a8ed9d716c3fe4bf62da7b118cfa14d))
* replace TypeDoc with native API documentation ([007ba83](https://github.com/sebastian-software/ardo/commit/007ba8304cc44335ee58cb15dcee124aad736fcf))
* show the page and an excerpt in search results ([c8c20b9](https://github.com/sebastian-software/ardo/commit/c8c20b9dddae88cf0400cf7a7ec48cf60a988e0a))
* support composable documentation shells ([738ea44](https://github.com/sebastian-software/ardo/commit/738ea4483c21476f8b93032fcda5ead02dcdb769))
* support document scrolling for docs ([#357](https://github.com/sebastian-software/ardo/issues/357)) ([533889b](https://github.com/sebastian-software/ardo/commit/533889b5a3db834fd7eac1abbf235e306bcd8eef))
* theme Ardo in JSX instead of the config ([50789b7](https://github.com/sebastian-software/ardo/commit/50789b727717e4f3c240ef69414388f19e111b58))
* wrap prompt code blocks instead of scrolling them ([8125bed](https://github.com/sebastian-software/ardo/commit/8125bed2adb4fe2aaf9b873142a212a93608c15c))


### Bug Fixes

* align the guide, frontmatter, and TypeScript peer with Ardo's behavior ([#413](https://github.com/sebastian-software/ardo/issues/413)) ([582d7ae](https://github.com/sebastian-software/ardo/commit/582d7ae9abec8976ff4ba7b5a3f59378da843f4d))
* coordinate search focus with mobile navigation ([#406](https://github.com/sebastian-software/ardo/issues/406)) ([7e27afe](https://github.com/sebastian-software/ardo/commit/7e27afee030f4ea54c25616e9d9624dd1e9fdd0d))
* **deps:** update dependency oxc-transform-react to ^0.154.0 ([6ec6052](https://github.com/sebastian-software/ardo/commit/6ec60521abb76bfa4df614dadc8d1d5313d71dad))
* derive the HTML code-block title bar from the code surface too ([987fd1c](https://github.com/sebastian-software/ardo/commit/987fd1c4d38d7e9de516326e94394f3c3bf2df55))
* emit UI styles once in the ardo cascade layer ([2b4d846](https://github.com/sebastian-software/ardo/commit/2b4d8462d341559a21cc84484f49de80d2722fc4))
* expand inherited API members through declaration namespaces ([7b43065](https://github.com/sebastian-software/ardo/commit/7b430657ba290443111eae0d33db6bcc7cf685bd))
* honor build output policies and versioned previews ([#403](https://github.com/sebastian-software/ardo/issues/403)) ([0ab52f1](https://github.com/sebastian-software/ardo/commit/0ab52f1c62534029c7ce97c2f41af9ebee51a47f))
* honor deployment paths in navigation and document defaults ([#407](https://github.com/sebastian-software/ardo/issues/407)) ([c982d7e](https://github.com/sebastian-software/ardo/commit/c982d7e44bbded00b294ea4c3f52903ff10a672a))
* include changelog and repair published package links ([#404](https://github.com/sebastian-software/ardo/issues/404)) ([c197844](https://github.com/sebastian-software/ardo/commit/c197844dd1d36224db232f728f0e469333b418ec))
* isolate documentation imports within their package ([#334](https://github.com/sebastian-software/ardo/issues/334)) ([70da8aa](https://github.com/sebastian-software/ardo/commit/70da8aa239ea098aef4821a42ea93e455abb21ce))
* keep API page headings in order and drop empty description columns ([33a3969](https://github.com/sebastian-software/ardo/commit/33a3969b0f719d5d4178d68ff6322816a1e0f8e6))
* keep page meta on pages that show a meta export in a code sample ([81eef9b](https://github.com/sebastian-software/ardo/commit/81eef9b64c53f987973165475f47a3db076f58f2))
* keep the footer inside bare layouts and style its links ([a8fb40f](https://github.com/sebastian-software/ardo/commit/a8fb40f38d0c9c408c7ea492b2597fbcc3404699))
* leave bare routes to their own site chrome ([#335](https://github.com/sebastian-software/ardo/issues/335)) ([b0184c8](https://github.com/sebastian-software/ardo/commit/b0184c8d468c0b8982ff4b155e9d0f8b89b97a53))
* measure content width in em instead of rem ([b69aae2](https://github.com/sebastian-software/ardo/commit/b69aae2931119e9eb43b4c95a79b282706f0784c))
* nest page headings below the page title in llms-full.txt ([#416](https://github.com/sebastian-software/ardo/issues/416)) ([5025f31](https://github.com/sebastian-software/ardo/commit/5025f318a6a203de52dee6accbe4e4d1d641b144))
* open collapsed sidebar groups and simplify the guide ([#410](https://github.com/sebastian-software/ardo/issues/410)) ([6bbcbb3](https://github.com/sebastian-software/ardo/commit/6bbcbb39884029ff5ae984e2cc5eb470b7ab6615))
* polish Ardo 6 setup, docs UI, and component tooling ([4096c80](https://github.com/sebastian-software/ardo/commit/4096c8026b2a18f5c602c31579f03a6ecffe33ee))
* preserve code and resolve links in LLM exports ([#402](https://github.com/sebastian-software/ardo/issues/402)) ([48638eb](https://github.com/sebastian-software/ardo/commit/48638eb572b9b816cb2da135950be1fc7e19ba0f))
* preserve reading focus and recover failed copies ([#400](https://github.com/sebastian-software/ardo/issues/400)) ([d57d0b3](https://github.com/sebastian-software/ardo/commit/d57d0b3e9e42b86b24e9c6d8dee608eec7b87e64))
* project MDX content for search and LLM exports ([7c6eef7](https://github.com/sebastian-software/ardo/commit/7c6eef781384fb2f77f1e1df94ca90a5bbfae5dc))
* recover setup copying and make code blocks keyboard accessible ([b351677](https://github.com/sebastian-software/ardo/commit/b351677917bf653c726fc8e19e5026cd05192bb7))
* refine chrome chevron and light theme icons ([b93c364](https://github.com/sebastian-software/ardo/commit/b93c364cb0c077b408abbcd8a9671b20c6357046))
* reject duplicate routes and invalid prerendered pages ([#405](https://github.com/sebastian-software/ardo/issues/405)) ([0f4f54c](https://github.com/sebastian-software/ardo/commit/0f4f54cb74daa8f0ab59d7a3ce152ec1ab67d00b))
* render tables, steps, task lists and code blocks cleanly ([710dc6a](https://github.com/sebastian-software/ardo/commit/710dc6a91744b4ac676185734091f596f30aefc6))
* resolve final Ardo 6 release regressions ([#411](https://github.com/sebastian-software/ardo/issues/411)) ([50cda75](https://github.com/sebastian-software/ardo/commit/50cda75e9f15116024079973fa01ba4a66455f37))
* show missing pages inside the site chrome ([716a92b](https://github.com/sebastian-software/ardo/commit/716a92bc9123de81548f1d5f3f4e86b739e950be))
* show the dark hero image on frontmatter home pages ([95c745e](https://github.com/sebastian-software/ardo/commit/95c745e1e82cf40f3624947a2a72feadf30a21e0))
* stop writing the unused search JSON files ([119c530](https://github.com/sebastian-software/ardo/commit/119c530a1d414982dcedf834167ce1048b241382))
* support custom documentation shells ([#355](https://github.com/sebastian-software/ardo/issues/355)) ([493e534](https://github.com/sebastian-software/ardo/commit/493e53405e906fbc051d9e9d7a9d00a7d338a642))
* support OXC parser 0.156.0 ([#436](https://github.com/sebastian-software/ardo/issues/436)) ([ccead99](https://github.com/sebastian-software/ardo/commit/ccead9901d1a7a0109d1da4fcce2bf24e5c6cd34))
* support sitemap exclusions for TSX routes ([#336](https://github.com/sebastian-software/ardo/issues/336)) ([4264002](https://github.com/sebastian-software/ardo/commit/426400285e4dc2980efd635f71a93b5d3c77c5a9))
* tab keys, sidebar scroll and two theme details ([#381](https://github.com/sebastian-software/ardo/issues/381)) ([1b8ad78](https://github.com/sebastian-software/ardo/commit/1b8ad78cc8e10563c0d2952b0444f046cdf39db7))
* update Ferriki and Ferromark for the new asset CDN paths ([#356](https://github.com/sebastian-software/ardo/issues/356)) ([97c0dfc](https://github.com/sebastian-software/ardo/commit/97c0dfceb20539eb8fcc729632be18dd0436104a))
* update OXC React transform to 0.155.0 ([#437](https://github.com/sebastian-software/ardo/issues/437)) ([eb3e6a8](https://github.com/sebastian-software/ardo/commit/eb3e6a8204fc9ea926ace27a775bad5e7b7d10c8))


### Performance

* cut the docs build time nearly in half ([b882862](https://github.com/sebastian-software/ardo/commit/b882862341b07bc52726324c8223370ca70abdce))
* cut the docs build time nearly in half and check links in the build output ([6a2e645](https://github.com/sebastian-software/ardo/commit/6a2e645a0f4087f51640b5275b11f5417eee88a9))
* keep React in its own client chunk ([b4ce110](https://github.com/sebastian-software/ardo/commit/b4ce1101d367f295768c63a13f85af7c7f4578b7))
* load MiniSearch on first search ([781c7fb](https://github.com/sebastian-software/ardo/commit/781c7fb659e28c1f18b4ba9837de7b3653ad9d4f))
* prepare native routes once with published Ferromark ([40a79de](https://github.com/sebastian-software/ardo/commit/40a79dee83b534ce1c37f5f2c939c0f1d74e3d14))


### Code Refactoring

* generate built-in icons with SVGR next to the UI code ([8e1bcbd](https://github.com/sebastian-software/ardo/commit/8e1bcbd15d76037b442b43c466d90f018ac27440))
* keep one public Basic example ([73f0e4e](https://github.com/sebastian-software/ardo/commit/73f0e4eb0889c6001eb0cc58af1b26e5eb99d30f))
* keep the follow-up helpers within the lint budget ([223d726](https://github.com/sebastian-software/ardo/commit/223d72693e208ad909cd0017c2b339bc34907f85))
* render literal TSX code blocks with Ferromark ([#327](https://github.com/sebastian-software/ardo/issues/327)) ([91c31a2](https://github.com/sebastian-software/ardo/commit/91c31a2854e0464e608cf5da826f786bdc719b8a))
* render literal TSX fences with Ferromark ([c97b685](https://github.com/sebastian-software/ardo/commit/c97b6852147c8644f6ef926193d9a98e88b40eaa))


### Documentation

* add the section icon license and credit Streamline ([4b636aa](https://github.com/sebastian-software/ardo/commit/4b636aa8f7f74a47cc77617e1f4cc84c4345fca6))
* document Ardo 6 without React Router ([3e181f1](https://github.com/sebastian-software/ardo/commit/3e181f13468bdef6b078bf66afeb59a2b6958f74))
* make deployment and component recipes executable ([#401](https://github.com/sebastian-software/ardo/issues/401)) ([e73b77a](https://github.com/sebastian-software/ardo/commit/e73b77a36be8ba896c5ac2fb4478f4d01498ba55))
* say native engines on the landing and put TypeScript 7 up front ([#426](https://github.com/sebastian-software/ardo/issues/426)) ([848556d](https://github.com/sebastian-software/ardo/commit/848556dece316b4c542039f4423243537830eccb))

## [5.0.0](https://github.com/sebastian-software/ardo/compare/ardo-v4.2.0...ardo-v5.0.0) (2026-10-03)


### ⚠ BREAKING CHANGES

* compile Markdown with Ferromark and Ferriki ([#322](https://github.com/sebastian-software/ardo/issues/322))

### Features

* compile Markdown with Ferromark and Ferriki ([#322](https://github.com/sebastian-software/ardo/issues/322)) ([bba461b](https://github.com/sebastian-software/ardo/commit/bba461b81555141197d0bbe4621afe575b1edc20))


### Bug Fixes

* restore React Router test compatibility ([5b8e362](https://github.com/sebastian-software/ardo/commit/5b8e362219289dd90a76377ba8a8dc8dc83952ca))

## [4.2.0](https://github.com/sebastian-software/ardo/compare/ardo-v4.1.0...ardo-v4.2.0) (2026-07-10)


### Features

* add external content collection reference ([5638c69](https://github.com/sebastian-software/ardo/commit/5638c696be07faa13bb493b5889f6d3505879d0a))
* add locale switcher ([0a3fadf](https://github.com/sebastian-software/ardo/commit/0a3fadf693cbf8b1a43792ccc8de2ba583c91f23))
* add static content collections ([714cfca](https://github.com/sebastian-software/ardo/commit/714cfca111b8b771c2907320d3465f23fddace4a))
* deliver v4.2 universal documentation workflows ([8e49e3c](https://github.com/sebastian-software/ardo/commit/8e49e3cbb58c6bb62320502db86dc0d48a58cdc5))
* detect locale content routes ([96bc520](https://github.com/sebastian-software/ardo/commit/96bc5208f8cb811e5ea58895bca220303634d9c5))
* enforce static documentation invariants ([d3a9e9e](https://github.com/sebastian-software/ardo/commit/d3a9e9eb9c25db6b4a6567449156f588c4cbc7c8))
* expose typed collection records ([4e55652](https://github.com/sebastian-software/ardo/commit/4e55652e51b133dccbe2e15c0cb4ba78be0781a6))
* generate locale-specific sidebars ([16e75e8](https://github.com/sebastian-software/ardo/commit/16e75e8159826c220299d33c69dbd422920ec6c3))
* generate static OpenAPI references ([9a976dd](https://github.com/sebastian-software/ardo/commit/9a976dd22383a32786e1cb2f9372b8ef17aac16b))
* validate page frontmatter metadata ([70470db](https://github.com/sebastian-software/ardo/commit/70470dbff482d58e29a278e0d9724a4e4176bf85))


### Bug Fixes

* avoid duplicate openapi generation ([853756b](https://github.com/sebastian-software/ardo/commit/853756b95cac3526b755bd5befb9ffb8a0bae23b))
* harden v4.2 release consumers and OpenAPI builds ([52064c5](https://github.com/sebastian-software/ardo/commit/52064c500db35ffa2afd6b8a48727432aa7a19b8))
* keep i18n routes below version base ([794e6d0](https://github.com/sebastian-software/ardo/commit/794e6d0aa8dd292db00fb15b9a7736f1f8ddcb52))
* preserve frontmatter redirects ([49f892e](https://github.com/sebastian-software/ardo/commit/49f892ee100b6f6cfdf115f58b091c5381854ca1))
* require lucide for UI consumers ([33b72c6](https://github.com/sebastian-software/ardo/commit/33b72c640484c34765466686f31bd7b3442ffe2e))
* satisfy v4.2 lint gate ([73b6189](https://github.com/sebastian-software/ardo/commit/73b61894a2e4e93e2ceafe239eb51c1fc7b66680))

## [4.1.0](https://github.com/sebastian-software/ardo/compare/ardo-v4.0.0...ardo-v4.1.0) (2026-07-09)


### Features

* add Mermaid diagram support for Markdown and MDX ([4704fd7](https://github.com/sebastian-software/ardo/commit/4704fd7b7db3d7fe2096bb8e0cc981731eae1d28)), closes [#67](https://github.com/sebastian-software/ardo/issues/67) [#290](https://github.com/sebastian-software/ardo/issues/290)
* add performance budgets for the docs build ([ba16eb9](https://github.com/sebastian-software/ardo/commit/ba16eb972fba01c12a41fb53c97140bcde2a9c14)), closes [#178](https://github.com/sebastian-software/ardo/issues/178) [#290](https://github.com/sebastian-software/ardo/issues/290)
* adopt Base UI as interaction layer foundation ([d1e2c9b](https://github.com/sebastian-software/ardo/commit/d1e2c9bc279c3df80f6d5e3e95fac05b3e9c101c)), closes [#290](https://github.com/sebastian-software/ardo/issues/290)
* rebuild Accordion and AccordionGroup on Base UI ([225ac0c](https://github.com/sebastian-software/ardo/commit/225ac0c95e8af8d8c8a92213d4097c2b6d0f4877)), closes [#72](https://github.com/sebastian-software/ardo/issues/72) [#290](https://github.com/sebastian-software/ardo/issues/290)


### Bug Fixes

* resolve rebase conflicts with v4.0.0 main ([beae4bc](https://github.com/sebastian-software/ardo/commit/beae4bc3278cee928ef90bf91d99017e3279d876)), closes [#290](https://github.com/sebastian-software/ardo/issues/290)


### Tests

* add Storybook stories for the Mermaid component ([9924f2d](https://github.com/sebastian-software/ardo/commit/9924f2d37543e8e558a42b498a8b7c7548263598))

## [4.0.0](https://github.com/sebastian-software/ardo/compare/ardo-v3.8.1...ardo-v4.0.0) (2026-07-09)


### ⚠ BREAKING CHANGES

* Ardo 4.0 stabilizes the major-version docs URL contract; production docs should use canonical /vN/ paths and preserve older major folders during static deployments.

### Features

* add brand shortcut ([5fa1007](https://github.com/sebastian-software/ardo/commit/5fa1007204a82a6f6e63cf12951464441c640e81))
* add content source mapping ([b8a100a](https://github.com/sebastian-software/ardo/commit/b8a100a993daff9a054b918083cb9b7ede8f3381))
* add docs versioning and pages deploy ([013c349](https://github.com/sebastian-software/ardo/commit/013c349fd02d74ff132b735d50f2d0c125252b64))
* add jsx-first site navigation ([dfab5d6](https://github.com/sebastian-software/ardo/commit/dfab5d6645577850b95ac4d4a72a297089de5950))
* add jsx-first site navigation ([55f0d4c](https://github.com/sebastian-software/ardo/commit/55f0d4c7894d7283aad0d7d78a178164a1a70acf))
* add route identity builder ([4496625](https://github.com/sebastian-software/ardo/commit/449662538abb35cfcf94610dc82239c11f52a86d))
* add route metadata to generated sidebars ([41c479f](https://github.com/sebastian-software/ardo/commit/41c479f89ee4d774fe1e0a6378b4283e7764ee66))
* add route metadata to search index ([fc030fd](https://github.com/sebastian-software/ardo/commit/fc030fd5f26892d24b6b987015525f645a2c95fb))
* add static section search records ([0613964](https://github.com/sebastian-software/ardo/commit/0613964c9688a98b0eb4581bc8597e34c9dc4359))
* enable versioned docs deployment ([e6b542b](https://github.com/sebastian-software/ardo/commit/e6b542b9c42ab743fe567feba66ae9868e5e443f))
* harden v4 docs deployment readiness ([e86cd4c](https://github.com/sebastian-software/ardo/commit/e86cd4cd44c1e412f9767c92870665e7368d6294)), closes [#288](https://github.com/sebastian-software/ardo/issues/288)
* prepare locale-prefixed docs URLs ([c0fe0e8](https://github.com/sebastian-software/ardo/commit/c0fe0e8577e147c152b9c5449082f1fcb99ed556))
* stabilize version switcher paths ([b97014e](https://github.com/sebastian-software/ardo/commit/b97014e22011ec91f87c2be86c8f1d2de6be02df))
* thread route identity through build outputs ([0d17a14](https://github.com/sebastian-software/ardo/commit/0d17a14553e21424f64f17f5a1af9c1f052243a4))


### Bug Fixes

* address generated sidebar review findings ([d1434e1](https://github.com/sebastian-software/ardo/commit/d1434e1b65dbbc74c2c9a60f96964c66df9d34b1))
* address generated sidebar review findings ([da48557](https://github.com/sebastian-software/ardo/commit/da4855725e92aaf47122fe9bd5e93efb49afa0cf))
* address roadmap review feedback ([d8190f9](https://github.com/sebastian-software/ardo/commit/d8190f921412f08b9071122c295539156a815cdc))
* keep runtime sidebar output stable ([fe1fef7](https://github.com/sebastian-software/ardo/commit/fe1fef76fd588570f6783f3797fac9e7327a2462))
* stabilize mobile docs navigation test ([6100143](https://github.com/sebastian-software/ardo/commit/610014342a8451fa6e0ad64365850f6f69e94d54))
* stabilize mobile docs navigation test ([97881e1](https://github.com/sebastian-software/ardo/commit/97881e1470389dd970aedcc167acc7f6a20efc30))


### Code Refactoring

* centralize page metadata for search outputs ([5ee609d](https://github.com/sebastian-software/ardo/commit/5ee609d0a3dc49e026e71e72b5e9f74b9724c9d8))
* name internal lifecycle phases ([315f920](https://github.com/sebastian-software/ardo/commit/315f92055c25414f0024295f7b5beadbaabca9d1))
* share frontmatter metadata parsing ([00e7726](https://github.com/sebastian-software/ardo/commit/00e7726e2a6ac4b21e04b6d8c11ac798c8a2a8e7))

## [3.8.1](https://github.com/sebastian-software/ardo/compare/ardo-v3.8.0...ardo-v3.8.1) (2026-07-08)


### Bug Fixes

* address GitHub Pages flatten review feedback ([e02c600](https://github.com/sebastian-software/ardo/commit/e02c6003bf15d1a523d8458d0a13af6630177d1f))
* flatten GitHub Pages prerender output ([4c5fa82](https://github.com/sebastian-software/ardo/commit/4c5fa823821ece38aa47687eb8792c58d5a15c58))

## [3.8.0](https://github.com/sebastian-software/ardo/compare/ardo-v3.7.0...ardo-v3.8.0) (2026-07-07)


### Features

* rework the sidebar navigation ([1332464](https://github.com/sebastian-software/ardo/commit/1332464108ffead5199689ae7566fb50505ae694))


### Bug Fixes

* mark linked sidebar parent active only on its own page ([36d592e](https://github.com/sebastian-software/ardo/commit/36d592e57ec519b4c63478dc124611398a0bc3f1)), closes [#277](https://github.com/sebastian-software/ardo/issues/277)


### Tests

* make parent-link class lookup attribute-order agnostic ([eeccac7](https://github.com/sebastian-software/ardo/commit/eeccac71c82e73c36c7a23064339e566a0d8af98))

## [3.7.0](https://github.com/sebastian-software/ardo/compare/ardo-v3.6.1...ardo-v3.7.0) (2026-07-07)


### Features

* add neutral theme hue ([#193](https://github.com/sebastian-software/ardo/issues/193)) ([642c568](https://github.com/sebastian-software/ardo/commit/642c5687152e8be101f67ce48048a6bc9c6db86f))
* add theme policy and token override APIs ([7b9221a](https://github.com/sebastian-software/ardo/commit/7b9221a23fc407211a54c49862e258990347f63f))
* add UI chrome labels and accessibility polish ([830a381](https://github.com/sebastian-software/ardo/commit/830a3813cba23f047db349138c0eb427f252e967))
* elevate the default theme with hue-derived depth and a tintable logo ([b1a719a](https://github.com/sebastian-software/ardo/commit/b1a719a6eb19c0588a6196f082015f7feca1c161))
* generate llms text artifacts ([#194](https://github.com/sebastian-software/ardo/issues/194)) ([a6203db](https://github.com/sebastian-software/ardo/commit/a6203db6cd2afbf06f9c796e1ce05b2a567c76d9))
* refine default UI to a calmer, more sophisticated baseline ([de87843](https://github.com/sebastian-software/ardo/commit/de8784397e2a4a3e179c013d78e9539a63879852))


### Bug Fixes

* allow default tabs to switch ([8f681c1](https://github.com/sebastian-software/ardo/commit/8f681c1f4613e78fe1190abc41219dcad1800fcc))
* apply configured mdx plugins ([a28532b](https://github.com/sebastian-software/ardo/commit/a28532b4f56da95d93cab6a825cfa73e042ce4d5))
* apply theme before hydration ([37df01d](https://github.com/sebastian-software/ardo/commit/37df01de90a77020ea999e32f4d1d9792e2f3958))
* correct full-bleed layout seams and orphaned sidebar rail indicator ([65d080d](https://github.com/sebastian-software/ardo/commit/65d080d33b042e4943074fb627dd80f5d221815e))
* correct P2 config and build core behavior ([823c034](https://github.com/sebastian-software/ardo/commit/823c034b928613c5f0b9688b3c247300abf5c51e))
* declare app runtime packages as peers ([17da14f](https://github.com/sebastian-software/ardo/commit/17da14f07e632cb663547c256cf09c929689e7a3))
* harden code highlighting and runtime helpers ([efebaa9](https://github.com/sebastian-software/ardo/commit/efebaa9d515a6d38b637131088893a582f953384))
* harden UI shell CSS and mobile chrome ([7076b86](https://github.com/sebastian-software/ardo/commit/7076b860999ac867e8b5a9fca3ea1255e40963dc))
* improve UI accessibility behavior ([d1c10bd](https://github.com/sebastian-software/ardo/commit/d1c10bd54822301bca3033b50df8fe0ea8fa378a))
* keep sidebar when frontmatter is malformed ([d7d0b80](https://github.com/sebastian-software/ardo/commit/d7d0b80b7d69f580c3fb16eb3555a8a824f0c575))
* protect typedoc output and cold builds ([4fe4867](https://github.com/sebastian-software/ardo/commit/4fe4867ad24c1ad27906c833e3bbe5821cd7a35d))
* refresh route virtual modules in dev ([09b04d3](https://github.com/sebastian-software/ardo/commit/09b04d395c44013369f87665eddf92f628d8baf9))
* reset default list padding/margin on sidebar, TOC, rail, and search ([bb2106c](https://github.com/sebastian-software/ardo/commit/bb2106cc921c88ee8e9f03803f9132f385028b1a))


### Code Refactoring

* restore intended code block vertical margin ([673b74e](https://github.com/sebastian-software/ardo/commit/673b74e0419c3c3fa8ce5e4a0bb332b9606b7316))
* use shadow tokens for hero button and feature card ([b120dca](https://github.com/sebastian-software/ardo/commit/b120dca555627403762b0a46d6c3c206c58b8f71))


### Documentation

* refresh guide and contributor references ([c36ab85](https://github.com/sebastian-software/ardo/commit/c36ab852ecc0347dd5a33ac80edc5ae626b22bd8))


### CI/CD

* test the Node 22 line instead of a pinned patch ([353c191](https://github.com/sebastian-software/ardo/commit/353c1917efda971657c135a2a0dfb3ac35a09403))


### Tests

* add browser and core coverage gates ([fe82169](https://github.com/sebastian-software/ardo/commit/fe821692fed357a9f16c21b4aa0ac2a3c22b76e9))
* address typedoc route review feedback ([540950f](https://github.com/sebastian-software/ardo/commit/540950f9028391593a7f957345cb8bdac6cdda6a))
* cover mdx built-in plugin defaults ([2fe4153](https://github.com/sebastian-software/ardo/commit/2fe41538b109f9c9ebce1447ddb0a382f3cade07))
* cover typedoc route ordering ([f8cbefd](https://github.com/sebastian-software/ardo/commit/f8cbefd063218f8972a66288bfe5e5209b59c06f))

## [3.6.1](https://github.com/sebastian-software/ardo/compare/ardo-v3.6.0...ardo-v3.6.1) (2026-06-21)


### Bug Fixes

* harden footer HTML rendering ([#190](https://github.com/sebastian-software/ardo/issues/190)) ([b1f5b47](https://github.com/sebastian-software/ardo/commit/b1f5b47ca4c4323e945e400957184e17ac37db01))

## [3.6.0](https://github.com/sebastian-software/ardo/compare/ardo-v3.5.0...ardo-v3.6.0) (2026-06-21)


### Features

* add Accordion components ([#141](https://github.com/sebastian-software/ardo/issues/141)) ([5ed5ee6](https://github.com/sebastian-software/ardo/commit/5ed5ee641d58b01ef1e5c75b9ba8ffe563cf8215))
* add Badge component ([#124](https://github.com/sebastian-software/ardo/issues/124)) ([09f2a59](https://github.com/sebastian-software/ardo/commit/09f2a598836fafb5af7a51c2de42d80096605d45))
* add build-time SEO and link outputs ([#185](https://github.com/sebastian-software/ardo/issues/185)) ([b82fdd2](https://github.com/sebastian-software/ardo/commit/b82fdd2428ce587159db553fa129afc690121d38))
* add Card and CardGroup components ([#140](https://github.com/sebastian-software/ardo/issues/140)) ([2e7156c](https://github.com/sebastian-software/ardo/commit/2e7156c57c2248d85f39d5a379285eb3d2a81828))
* add social metadata generation ([#186](https://github.com/sebastian-software/ardo/issues/186)) ([7544490](https://github.com/sebastian-software/ardo/commit/7544490ea719e3486619b06efd4db30588c37659))


### Bug Fixes

* expose search as accessible combobox ([#183](https://github.com/sebastian-software/ardo/issues/183)) ([a9d0dcb](https://github.com/sebastian-software/ardo/commit/a9d0dcb0d678fd6185854b2ac3853555e627b32e))
* make mobile drawer modal-safe ([#184](https://github.com/sebastian-software/ardo/issues/184)) ([0f68fab](https://github.com/sebastian-software/ardo/commit/0f68fab82a99e4557f670fa85fd0ce6cdaa83263))
* make tabs accessible ([#182](https://github.com/sebastian-software/ardo/issues/182)) ([3fc2eac](https://github.com/sebastian-software/ardo/commit/3fc2eac14cefce798afcbb8082dce03c7a1e75db))

## [3.5.0](https://github.com/sebastian-software/ardo/compare/ardo-v3.4.0...ardo-v3.5.0) (2026-05-22)


### Features

* spacing polish for heading rhythm, code and card padding ([7ce4f6e](https://github.com/sebastian-software/ardo/commit/7ce4f6ee79b9d242dc3f5a46808d544a6966c089))

## [3.4.0](https://github.com/sebastian-software/ardo/compare/ardo-v3.3.0...ardo-v3.4.0) (2026-05-21)


### Features

* context-aware sidebar rail with auto sidebars and bare layouts ([f7f2a69](https://github.com/sebastian-software/ardo/commit/f7f2a698046b78a8ab55a2549008934302cc87d2))
* duo-tone color system with warm chrome and cool code surfaces ([99a895d](https://github.com/sebastian-software/ardo/commit/99a895d15c1e5594080656f1581f0af066630d75))
* move search into the header with a mobile overlay ([b5025d7](https://github.com/sebastian-software/ardo/commit/b5025d7cc5438d34672e92c27c1314ae9adc6856))

## [3.3.0](https://github.com/sebastian-software/ardo/compare/ardo-v3.2.1...ardo-v3.3.0) (2026-05-09)


### Features

* **ardo:** add lean favicon generation ([e2697df](https://github.com/sebastian-software/ardo/commit/e2697df78e327c66185d812f204b4a53ad084f26))
* **ardo:** merge default docs redesign ([1a4dea4](https://github.com/sebastian-software/ardo/commit/1a4dea4ebbf29503248c466672104e375858f5cb))
* **ardo:** redesign default docs UI ([f51712e](https://github.com/sebastian-software/ardo/commit/f51712edda7dd69d10501ae7665aa5e45afe14b0))
* **ardo:** support generated sidebar section order ([f44fb8e](https://github.com/sebastian-software/ardo/commit/f44fb8ec2a015f3c9fbb2833375aa8983ebdf222))
* **ardo:** support generated sidebar section order ([5de6dda](https://github.com/sebastian-software/ardo/commit/5de6dda10524996137d60ed4998e1704b81d285b))


### Bug Fixes

* **ui:** align sidebar collapse icons ([061e269](https://github.com/sebastian-software/ardo/commit/061e269245bbdef120d6d390298db4b85c3bcd4f))
* **ui:** widen and wrap footer layout ([1b4a95b](https://github.com/sebastian-software/ardo/commit/1b4a95bb11ec8f2ea350933245a0067db98c4641))


### Documentation

* polish positioning and homepage design ([b207e8f](https://github.com/sebastian-software/ardo/commit/b207e8ffc21dcf34dc3b2d1a38c4b035457715fe))

## [3.2.1](https://github.com/sebastian-software/ardo/compare/ardo-v3.2.0...ardo-v3.2.1) (2026-05-07)


### Bug Fixes

* **ardo:** resolve eslint violations ([c74095c](https://github.com/sebastian-software/ardo/commit/c74095ced4c19ce29da1f94994bb93d66b6030e8))
* updated deps ([744032a](https://github.com/sebastian-software/ardo/commit/744032a0d6151ebd0be07df04c94a8a60914048f))

## [3.2.0](https://github.com/sebastian-software/ardo/compare/ardo-v3.1.0...ardo-v3.2.0) (2026-04-01)


### Features

* add breadcrumb navigation for mobile layout ([5fa60b5](https://github.com/sebastian-software/ardo/commit/5fa60b5573f3d89710e7c111eed0924f49d10c5c))
* implement data-driven TOC pipeline for MDX pages ([b9f6fb2](https://github.com/sebastian-software/ardo/commit/b9f6fb20d35615f80f25b208d7726adcda635d68))
* **ui:** restore steps component and clean typedoc output ([42f2108](https://github.com/sebastian-software/ardo/commit/42f21080450b7aef80918634138e8bf2061921f4))


### Bug Fixes

* auto fix eslint issues ([ac4668d](https://github.com/sebastian-software/ardo/commit/ac4668d85d4d0263cd75dd4c9c2b95ccdc23c0e9))
* auto fix eslint regex escaping issues ([37695fa](https://github.com/sebastian-software/ardo/commit/37695fa4a49bcd5e57327b911a73e3fd301e9c18))
* extract MobileMenu component to reduce Header line count ([9bad5ff](https://github.com/sebastian-software/ardo/commit/9bad5ffc23f4e99040ad91e8efa9dfd1bbc84e76))
* inject search into custom sidebar via cloneElement ([3ddf607](https://github.com/sebastian-software/ardo/commit/3ddf6075b00952feeea40d92c9ecab92fbbad63e))
* remove search from header (now lives in sidebar) ([d9c08e1](https://github.com/sebastian-software/ardo/commit/d9c08e11978064c4cafe4e98ff04d52bc8badefc))
* render search popover as portal to escape overflow clipping ([69c7a02](https://github.com/sebastian-software/ardo/commit/69c7a02d6c60e71a240d99782575d2c381472b9b))
* resolve all lint errors across packages ([f3bcafe](https://github.com/sebastian-software/ardo/commit/f3bcafe9fe7a7efc22f12e6e0d1dabc5cbe0af8c))
* resolve lint errors across breadcrumb, search, and header ([1eaf273](https://github.com/sebastian-software/ardo/commit/1eaf273da8215165f7d8048e51e2fb11db183525))
* resolve lint errors in TOC pipeline and MDX provider ([37529ac](https://github.com/sebastian-software/ardo/commit/37529acf2e7846938b834002f1ed3587232cdc37))
* resolve TypeScript strict mode errors ([5ae8a8b](https://github.com/sebastian-software/ardo/commit/5ae8a8bbcd2a41cc5b14e5ffbd3b09217fcdf18a))
* resolve TypeScript strict mode errors across packages ([967803a](https://github.com/sebastian-software/ardo/commit/967803a7645fdf270d2500f984b330b083bdd171))
* search always in sidebar, close button hover, clean up mobile CSS ([8322e17](https://github.com/sebastian-software/ardo/commit/8322e1779b0d2932a13f61cc52c4de326230b669))
* search popover can extend beyond sidebar width ([4f97920](https://github.com/sebastian-software/ardo/commit/4f979204b229af8b3baf195f82cd8c28ef86743f))
* search popover clicks work with portal rendering ([43e64ff](https://github.com/sebastian-software/ardo/commit/43e64ff39cab61d2b46d4a20a0a0604d00cd25ed))
* search popover no longer clipped by sidebar overflow ([69efe48](https://github.com/sebastian-software/ardo/commit/69efe4865d4d71186a5604c55aba37e9210151d8))
* search popover overflow and focus ring styling ([245d9d2](https://github.com/sebastian-software/ardo/commit/245d9d22f02474e0b5af91fc3c0053e7ee2038ae))
* search popover width matches sidebar, no horizontal overflow ([bfc75d2](https://github.com/sebastian-software/ardo/commit/bfc75d2dece0d3ac2d10daf0e47ebfa8f382aabe))
* show sidebar navigation in mobile slide-in panel ([20cf721](https://github.com/sebastian-software/ardo/commit/20cf721b7a0396bac07136d316c567c3401b935e))
* simplify to clean 3-column layout (sidebar | content | toc) ([b8d698d](https://github.com/sebastian-software/ardo/commit/b8d698df7bcca2d71f303dbd65dbf750f9f7566c))
* **styles:** sort code block css imports ([ad59072](https://github.com/sebastian-software/ardo/commit/ad59072f029655e5a66dd7e01236111a301c8b83))
* TOC sticky positioning and accurate scrollspy tracking ([fdd628a](https://github.com/sebastian-software/ardo/commit/fdd628a6b4ce25644abaab541640edf2575b94b4))
* **ui:** reset sidebar accordion button styles ([9520c09](https://github.com/sebastian-software/ardo/commit/9520c09f5ebc645b8cc6be27f56e0e284a48d2e4))
* use ArdoCodeBlock tag name in codeblock highlight plugin ([23c6284](https://github.com/sebastian-software/ardo/commit/23c62848bf7cb9b4d29dcd359d807db75ce0b118))


### Code Refactoring

* **ardo:** simplify codeblock and sidebar lint hotspots ([d03fb08](https://github.com/sebastian-software/ardo/commit/d03fb08fc7a43276c921cc156f7321680a70307a))
* **ardo:** split shiki pipeline and relax fs filename rule ([f12d94b](https://github.com/sebastian-software/ardo/commit/f12d94b379d52017e8e4b537a59d7af43adb571e))
* **ardo:** split typedoc and vite plugin helpers ([cfba512](https://github.com/sebastian-software/ardo/commit/cfba512b8dbab62c9fc901174498290a85ef45b8))
* extend theme system with fontSize scale, spacing tokens, and badge colors ([6ba5f9f](https://github.com/sebastian-software/ardo/commit/6ba5f9f4bdccdff11cf8aaae8f1e53858ba47aed))
* Mintlify-style card layout with fixed viewport and sidebar search ([aaf934c](https://github.com/sebastian-software/ardo/commit/aaf934c991b502f6a6f22c8fc42c41c6dc3c6fad))
* mobile menu as slide-in panel with unified 1024px breakpoint ([2789353](https://github.com/sebastian-software/ardo/commit/2789353999746ad268b802aba51c6f0d9ff1c0b0))
* polish content spacing, code blocks, and callout containers ([8cf4d58](https://github.com/sebastian-software/ardo/commit/8cf4d583c8085d1749d3005258b4fa018a54c45e))
* polish sidebar navigation spacing and alignment ([6c1160c](https://github.com/sebastian-software/ardo/commit/6c1160cc54571e66e74402ee87c4d19cc3662d20))
* prefix all public components, hooks, and types with Ardo ([73f83a7](https://github.com/sebastian-software/ardo/commit/73f83a793f235d8cf7bee4a04baf3759d027bcaa))
* redesign UI components for editorial refinement ([1cb37b0](https://github.com/sebastian-software/ardo/commit/1cb37b0686299610f4a7f8daf4c2843fb01597fb))
* remove themeConfig, move UI configuration to JSX props ([613ba58](https://github.com/sebastian-software/ardo/commit/613ba58a5a25d0b2f0c5d91e7e7826f398ae61d3))
* replace ArdoFeatures items prop with children-based composition ([d6b43cf](https://github.com/sebastian-software/ardo/commit/d6b43cfc0cef070c0e2e349b8510394e9721c91e))
* replace hardcoded ardo- CSS class names with Vanilla Extract styles ([f5490a4](https://github.com/sebastian-software/ardo/commit/f5490a40f310ce707601830c99a70c86e0e69868))
* replace shiki per-element class names with structural selectors ([060b2eb](https://github.com/sebastian-software/ardo/commit/060b2ebd688a35175f816503b5d44ffc2cb4fa4e))
* use short Vanilla Extract class name identifiers ([9a43962](https://github.com/sebastian-software/ardo/commit/9a43962cfcfe484e558fdb8b0b447fc246d56c9f))
* use Vanilla Extract generated class for shiki container ([5a9bf76](https://github.com/sebastian-software/ardo/commit/5a9bf769e3373c04aff4e33d935f9bd0639cdcee))

## [3.1.0](https://github.com/sebastian-software/ardo/compare/ardo-v3.0.5...ardo-v3.1.0) (2026-03-04)


### Features

* add Storybook, migrate to Vanilla Extract, and add brand color customization ([bd1fbd0](https://github.com/sebastian-software/ardo/commit/bd1fbd0a9be8705ffd43112f523bbc76724ecca4))

## [3.0.5](https://github.com/sebastian-software/ardo/compare/ardo-v3.0.4...ardo-v3.0.5) (2026-03-04)


### Bug Fixes

* **ui:** expose sidebar content in mobile burger menu ([a6f9219](https://github.com/sebastian-software/ardo/commit/a6f9219a51aabe49dd58c6968a617eac124a29d2))
* **ui:** restore mobile nav toggle and tabs default behavior ([cfaa704](https://github.com/sebastian-software/ardo/commit/cfaa7041bff2dd74f06c3170b6f1a200e742849b))


### Code Refactoring

* **ui:** split mobile top nav from sidebar burger menu ([ae7efd9](https://github.com/sebastian-software/ardo/commit/ae7efd9d7c6b46007dafbfd57db4f468bad5a6f7))

## [3.0.4](https://github.com/sebastian-software/ardo/compare/ardo-v3.0.3...ardo-v3.0.4) (2026-03-03)


### Bug Fixes

* remove server-only re-exports from main entry point ([60a7af5](https://github.com/sebastian-software/ardo/commit/60a7af51ae82eda85493275121b3bdcfddcf6763)), closes [#85](https://github.com/sebastian-software/ardo/issues/85)


### Code Refactoring

* remove fsevents external workaround ([3a3c1ef](https://github.com/sebastian-software/ardo/commit/3a3c1efd53d863f6f332955bc6ca6ab42fe8d668))

## [3.0.3](https://github.com/sebastian-software/ardo/compare/ardo-v3.0.2...ardo-v3.0.3) (2026-03-03)


### Bug Fixes

* externalize fsevents in both client and SSR builds ([e23566a](https://github.com/sebastian-software/ardo/commit/e23566a303b061f1726815880cf668e791a7fb70)), closes [#85](https://github.com/sebastian-software/ardo/issues/85)

## [3.0.2](https://github.com/sebastian-software/ardo/compare/ardo-v3.0.1...ardo-v3.0.2) (2026-03-03)


### Bug Fixes

* move fsevents external from build to ssr config ([fa40a26](https://github.com/sebastian-software/ardo/commit/fa40a2636362e52e73c7d2ee2a655d186cff0dd1)), closes [#85](https://github.com/sebastian-software/ardo/issues/85)

## [3.0.1](https://github.com/sebastian-software/ardo/compare/ardo-v3.0.0...ardo-v3.0.1) (2026-03-03)


### Bug Fixes

* externalize fsevents to prevent Rolldown UTF-8 parse error ([6d0ccda](https://github.com/sebastian-software/ardo/commit/6d0ccdaba3d78aa7698c084ab0c28b8e5c2c472d)), closes [#85](https://github.com/sebastian-software/ardo/issues/85)


### Documentation

* add upstream issue references to fsevents workaround comment ([87b3170](https://github.com/sebastian-software/ardo/commit/87b31701b8c7f75add0f9385bbac0d6ad1c089e6))

## [3.0.0](https://github.com/sebastian-software/ardo/compare/ardo-v2.8.0...ardo-v3.0.0) (2026-03-03)


### ⚠ BREAKING CHANGES

* The `:::tip`, `:::warning`, `:::danger`, `:::info`, `:::note`, and `:::code-group` directive syntax is removed. Use JSX components (`<Tip>`, `<Warning>`, `<Danger>`, `<Info>`, `<Note>`, `<CodeGroup>`) instead — they are auto-registered in MDX and require no imports.

### Features

* expand bundled Shiki languages for documentation use cases ([797186e](https://github.com/sebastian-software/ardo/commit/797186ec7d8aaf208874cce7be397756babfbe3c))
* remove container directive syntax in favor of JSX components ([7374efb](https://github.com/sebastian-software/ardo/commit/7374efb8caee507e2987189162f498d749a4c116))


### Bug Fixes

* handle &gt; characters in CodeBlock code prop for build-time highlighting ([f963ba3](https://github.com/sebastian-software/ardo/commit/f963ba3619e7a996ee47d6eaa0a7b28d6d92382d))
* prevent empty Shiki lines from collapsing in code blocks ([4f00132](https://github.com/sebastian-software/ardo/commit/4f001324f23a243e70e11ed7a05cb4f5e8c366c8))
* use mdx language for homepage code example highlighting ([e0ab704](https://github.com/sebastian-software/ardo/commit/e0ab704ef1a98733cb1e7cc817f8a74480fcfab6))

## [2.8.0](https://github.com/sebastian-software/ardo/compare/ardo-v2.7.2...ardo-v2.8.0) (2026-03-03)


### Features

* improve CodeBlock usability outside MDX pipeline ([354d4ac](https://github.com/sebastian-software/ardo/commit/354d4ace384cafd2307c6c489ddf436c5e480c01)), closes [#66](https://github.com/sebastian-software/ardo/issues/66)
* support children as code source in CodeBlock with auto-outdent ([ca9c3ab](https://github.com/sebastian-software/ardo/commit/ca9c3ab7d264e1efdc0a800c440929f9d9688e60))
* support plain text children in CodeBlock ([11dcbb1](https://github.com/sebastian-software/ardo/commit/11dcbb11ab9a6363fca3822043bb09bd9880d5ff))

## [2.7.2](https://github.com/sebastian-software/ardo/compare/ardo-v2.7.1...ardo-v2.7.2) (2026-02-26)


### Bug Fixes

* resolve TypeDoc index module name via cache iteration ([80d4b71](https://github.com/sebastian-software/ardo/commit/80d4b71de24961ed2abc5a51a8500b784a1153e9)), closes [#54](https://github.com/sebastian-software/ardo/issues/54)

## [2.7.1](https://github.com/sebastian-software/ardo/compare/ardo-v2.7.0...ardo-v2.7.1) (2026-02-26)


### Bug Fixes

* provide default favicon to prevent browser console warnings ([d13b682](https://github.com/sebastian-software/ardo/commit/d13b6823d125cdc171e223de923c01db81937a44))
* provide default favicon to prevent browser console warnings ([1cf167d](https://github.com/sebastian-software/ardo/commit/1cf167d31d7ea29ad001ae4bddf2dd26a6abd6a7)), closes [#55](https://github.com/sebastian-software/ardo/issues/55)
* resolve package name per source file instead of globally ([902bfe9](https://github.com/sebastian-software/ardo/commit/902bfe91749b4252486c26fb941c26958149770b))
* update logo and favicon to new lineart version ([eeba325](https://github.com/sebastian-software/ardo/commit/eeba3256f3c632eba711982b473d6217b718678f))
* use Ardo logo as default favicon to prevent browser console warnings ([61d9667](https://github.com/sebastian-software/ardo/commit/61d9667a68a73e4d0ad7f8a74605b449f2489c4c)), closes [#55](https://github.com/sebastian-software/ardo/issues/55)
* use package name instead of 'index' for TypeDoc module names ([05c73d7](https://github.com/sebastian-software/ardo/commit/05c73d7eadf4ed9dd051882b4ea591152c5dcc71))
* use package name instead of 'index' for TypeDoc module names ([6e5724a](https://github.com/sebastian-software/ardo/commit/6e5724a8b1851ba5571540919ba0e45381b0929b)), closes [#54](https://github.com/sebastian-software/ardo/issues/54)
* use read-package-up for async package name resolution in TypeDoc ([0a4d115](https://github.com/sebastian-software/ardo/commit/0a4d1152be38699dadc07cb3fe4317ab85a4f494))

## [2.7.0](https://github.com/sebastian-software/ardo/compare/ardo-v2.6.0...ardo-v2.7.0) (2026-02-13)


### Features

* add ArdoRoot combo component combining Provider, Layout, and routing ([dcd4893](https://github.com/sebastian-software/ardo/commit/dcd4893487a3999703fbfab5012e907786d48efc))
* add RootLayout component to eliminate html/head/body boilerplate ([d1df64e](https://github.com/sebastian-software/ardo/commit/d1df64e15834b82512a0180882734d719dea872b))
* make Footer context-aware with automatic config resolution ([a6ec21f](https://github.com/sebastian-software/ardo/commit/a6ec21fdb07fac109ff2a571f757b474ea0365cf))
* make Header context-aware with automatic title and logo resolution ([85af709](https://github.com/sebastian-software/ardo/commit/85af7092477e9bfaa7c7221bf03132e4d472c131))
* make Sidebar context-aware with automatic rendering from virtual module ([77948b0](https://github.com/sebastian-software/ardo/commit/77948b095d6798cc3b8e6e7bac4dc394cfc817a0))
* ship virtual module types via ardo/virtual, eliminate vite-env.d.ts ([3c2d0ea](https://github.com/sebastian-software/ardo/commit/3c2d0eaf9943425f1b28daaa59cf96c4192ae378))


### Bug Fixes

* remove unused SocialLinkConfig import in Header ([a9f6b2c](https://github.com/sebastian-software/ardo/commit/a9f6b2ce4d1cecbf6a569582c8fd01ea3bab0d38))


### Code Refactoring

* simplify all root.tsx files using ArdoRoot and RootLayout ([a96bb55](https://github.com/sebastian-software/ardo/commit/a96bb5590b6449e8552bb905a53ae139850d2242))

## [2.6.0](https://github.com/sebastian-software/ardo/compare/ardo-v2.5.0...ardo-v2.6.0) (2026-02-13)


### Features

* add automatic title meta tags and rename Press to Ardo ([19da807](https://github.com/sebastian-software/ardo/commit/19da807fb6011b9fdca794b12766f55bdd5345ea))
* add git commit hash to footer build info ([603c53d](https://github.com/sebastian-software/ardo/commit/603c53d4b97041dca588182a8a2ba5d141fac2f3))
* add Steps and FileTree components, configuration reference, and showcase page ([826ccae](https://github.com/sebastian-software/ardo/commit/826ccae5cba53b455aad31a4d3362826d801bea6))
* switch docs hosting from GitHub Pages to Vercel ([3a88fad](https://github.com/sebastian-software/ardo/commit/3a88fad52634a4e152c397908e37786102aaef0e))


### Bug Fixes

* sidebar group title link uses correct styling and exact path matching ([9521b2f](https://github.com/sebastian-software/ardo/commit/9521b2fd7d0c7fbcd46a2176b64e0010e82dbf7d))

## [2.5.0](https://github.com/sebastian-software/ardo/compare/ardo-v2.4.1...ardo-v2.5.0) (2026-02-12)


### Features

* add version display, build timestamp, sponsor link in footer ([691b047](https://github.com/sebastian-software/ardo/commit/691b047c81763ab80e41f30fb60bada732d8464a))
* add version display, build timestamp, sponsor link in footer ([8b66bdc](https://github.com/sebastian-software/ardo/commit/8b66bdc7b195be79d20bd5e9ba2913fb81a5d55c)), closes [#43](https://github.com/sebastian-software/ardo/issues/43)
* replace lucide-react with external SVG icons, add sideEffects, lazy-load search ([d6052f5](https://github.com/sebastian-software/ardo/commit/d6052f5180d6696bb5ce1b5be87dff22fcbfad5d)), closes [#43](https://github.com/sebastian-software/ardo/issues/43)
* replace lucide-react with external SVG icons, lazy-load search ([ca07af1](https://github.com/sebastian-software/ardo/commit/ca07af19f12bb7c32d4496361ddacd969710db94))


### Bug Fixes

* align all Shiki theme fallbacks with config defaults ([e64c89e](https://github.com/sebastian-software/ardo/commit/e64c89efa7a68d21d741b4e72d9bb92f5802f13d))
* apply default markdown theme in vite plugin for shiki ([908eb73](https://github.com/sebastian-software/ardo/commit/908eb73b55cddf4da5afde231d92532f0993a32a))
* format styles.css icon classes with prettier ([bf75f05](https://github.com/sebastian-software/ardo/commit/bf75f0549a631289ce67df4b9191c53caeeb1448))
* single source of truth for Shiki theme defaults ([1f1e7dd](https://github.com/sebastian-software/ardo/commit/1f1e7dd296da233793e6cd7588a98e343ca16c2c))

## [2.4.1](https://github.com/sebastian-software/ardo/compare/ardo-v2.4.0...ardo-v2.4.1) (2026-02-12)


### Bug Fixes

* align vite plugin Shiki theme fallbacks with config defaults ([2201bdc](https://github.com/sebastian-software/ardo/commit/2201bdca5ebf05b3b20adcd9a3a8a856488f4983))
* align vite plugin Shiki theme fallbacks with config defaults ([243686f](https://github.com/sebastian-software/ardo/commit/243686fae63b80ac0c6cb74d3432e4e06e4e7122))

## [2.4.0](https://github.com/sebastian-software/ardo/compare/ardo-v2.3.0...ardo-v2.4.0) (2026-02-11)


### Features

* replace inline SVGs with Lucide icons and improve accessibility ([7624ff9](https://github.com/sebastian-software/ardo/commit/7624ff9ccfed9d4208701736c6bfcf70283f6430))
* style refinements for brand consistency ([a3ff42c](https://github.com/sebastian-software/ardo/commit/a3ff42cdba97af1dccdf2d89961f65cd6d79105c))
* style refinements for brand consistency and readability ([635841c](https://github.com/sebastian-software/ardo/commit/635841c11c8509bf49b7b5ed8beaecaa5c50cb76))


### Bug Fixes

* align config test with actual default theme names ([806f7e0](https://github.com/sebastian-software/ardo/commit/806f7e04d38fa20815f05c9fd4622b07461fdfca))

## [2.3.0](https://github.com/sebastian-software/ardo/compare/ardo-v2.2.2...ardo-v2.3.0) (2026-02-11)


### Features

* add icon prop to HeroAction ([4d46119](https://github.com/sebastian-software/ardo/commit/4d46119bb288ce9757f089301ec6731260561eaf))
* add icon prop to HeroAction for button icons ([b4e87a6](https://github.com/sebastian-software/ardo/commit/b4e87a6a37b4a7a3df810c568ac0c880dd50e5ac))

## [2.2.2](https://github.com/sebastian-software/ardo/compare/ardo-v2.2.1...ardo-v2.2.2) (2026-02-11)


### Bug Fixes

* return "/" instead of undefined from detectGitHubBasename in dev mode ([afc8679](https://github.com/sebastian-software/ardo/commit/afc8679797c8e367a869ef200cdad055f70cb235))

## [2.2.1](https://github.com/sebastian-software/ardo/compare/ardo-v2.2.0...ardo-v2.2.1) (2026-02-11)


### Bug Fixes

* skip GitHub Pages basename in dev mode ([14d0adf](https://github.com/sebastian-software/ardo/commit/14d0adfa2dee9110ebec4d01988d999216afbc9b))

## [2.2.0](https://github.com/sebastian-software/ardo/compare/ardo-v2.1.1...ardo-v2.2.0) (2026-02-11)


### Features

* add API nav links to scaffold and detect description from package.json ([3ea39a5](https://github.com/sebastian-software/ardo/commit/3ea39a5ad2e3341d6dd2fe7fb8f8c6bf5a4e8a40))

## [2.1.1](https://github.com/sebastian-software/ardo/compare/ardo-v2.1.0...ardo-v2.1.1) (2026-02-09)


### Bug Fixes

* **ardo:** set explicit button type for search clear action ([81f2df5](https://github.com/sebastian-software/ardo/commit/81f2df538c913d409f9d3c97bd97d9c0bacf8fd7))

## [2.1.0](https://github.com/sebastian-software/ardo/compare/ardo-v2.0.1...ardo-v2.1.0) (2026-02-09)


### Features

* auto-detect project metadata from package.json for footer ([0129df7](https://github.com/sebastian-software/ardo/commit/0129df7a8d7ba55c23c2fa1d42bb364c0806f5c3))
* refresh UI with editorial/modern look and feel ([7959769](https://github.com/sebastian-software/ardo/commit/795976968ec408fb080e253e9565c7c57519a755))


### Bug Fixes

* add code-group support and fix container directive syntax in MDX ([54e36a5](https://github.com/sebastian-software/ardo/commit/54e36a5654105d8aa5232a369b787ade6956c340))
* correct line highlighting, line numbers, and highlight indent ([a6a124a](https://github.com/sebastian-software/ardo/commit/a6a124a1c8fbd0453666fdfa8e0354d80e61282e))
* correct TypeDoc links for index routes in React Router ([ec1b630](https://github.com/sebastian-software/ardo/commit/ec1b630fbc479f853010517dcbef7f7850fc9981))
* enable line highlighting and line numbers for MDX code blocks ([9a3bd85](https://github.com/sebastian-software/ardo/commit/9a3bd857dd1d79ed278ffe1a5aa04340d887d92f))
* reduce code-group double borders and compact container padding ([98a76dc](https://github.com/sebastian-software/ardo/commit/98a76dc2c9ecbc2b49b5bbc29d5b3b4e0fc56d7a))
* resolve code block line spacing and container directive rendering ([9275432](https://github.com/sebastian-software/ardo/commit/9275432b6c5e7943be057fa8bdc16033f667670b))
* style formatting ([a15564b](https://github.com/sebastian-software/ardo/commit/a15564b6d044dc3619ef53ea7eb3af94a1d02381))
* update docs references, improve TOC heading IDs, and harden scaffold ([1d05a9b](https://github.com/sebastian-software/ardo/commit/1d05a9b2219b5d1c8c16c6d28d79d8aa641e55d2))

## [2.0.1](https://github.com/sebastian-software/ardo/compare/ardo-v2.0.0...ardo-v2.0.1) (2026-01-31)


### Miscellaneous

* **ardo:** Synchronize ardo versions

## [2.0.0](https://github.com/sebastian-software/ardo/compare/ardo-v1.2.3...ardo-v2.0.0) (2026-01-30)


### ⚠ BREAKING CHANGES

* Import path changed from ardo/theme to ardo/ui

### Features

* add Icon component and improve UI components ([eca1f3f](https://github.com/sebastian-software/ardo/commit/eca1f3fc0f98475af2c5f9a1e333edb371241819))
* add type-safe route support for Sidebar and Nav links ([6d2b06a](https://github.com/sebastian-software/ardo/commit/6d2b06a3bf376804d9b546599fdeacca78f94de6))
* expand homepage with marketing sections ([d496755](https://github.com/sebastian-software/ardo/commit/d4967559c5931c5d4799a2a4383c1b3d33ecb56f))
* export additional types and improve MDX provider ([fac0d2c](https://github.com/sebastian-software/ardo/commit/fac0d2cb02643a7bba128b65f68c9eae4d28b0ab))
* implement search using virtual module ([f742235](https://github.com/sebastian-software/ardo/commit/f74223598ac0775c3fd0fd650f59ac2db4419816))
* improve API index page with grouped and sorted entries ([dfa6bc2](https://github.com/sebastian-software/ardo/commit/dfa6bc28b2e2ebb583edbe9eab573091e5c3c06d))
* type-safe links for Hero actions ([b9b328b](https://github.com/sebastian-software/ardo/commit/b9b328b9e3ff8bb803bbf60e13623ca069a4f966))


### Bug Fixes

* align header logo with sidebar text ([e832c03](https://github.com/sebastian-software/ardo/commit/e832c030c3669d827283d48f92d5c92af2b6a42b))
* correct shiki configuration for MDX plugin ([bc06257](https://github.com/sebastian-software/ardo/commit/bc062571656913a68f33eaa3fa1c90c1062dca37))
* generate index routes as {slug}/index.tsx ([a6a839b](https://github.com/sebastian-software/ardo/commit/a6a839b56c8aff6b10ee0707b426518ed5800c0c))
* only log route generation on initial startup ([1543129](https://github.com/sebastian-software/ardo/commit/1543129b1db0577c287ee6ee92bc72e3327111d6))
* remove duplicate React plugin from Vite config ([a68208c](https://github.com/sebastian-software/ardo/commit/a68208c01ff2e5eba471a312784804d5b74b2db2))
* remove max-width from header container ([c962c4d](https://github.com/sebastian-software/ardo/commit/c962c4d30369135810595fee58a02a33817f989b))
* resolve CSS and routing issues after React Router migration ([95a66a5](https://github.com/sebastian-software/ardo/commit/95a66a5b93f83b86c4d73c39ed1bfb772c368832))
* update prettierignore and format files ([d80c904](https://github.com/sebastian-software/ardo/commit/d80c90455e30ec25dc802c3c1f2a884039dd08b8))
* use React Router Link for internal MDX links ([5744338](https://github.com/sebastian-software/ardo/commit/5744338aacacff7c79e04a5bcbf0b61c8d553603))


### Code Refactoring

* improve TypeDoc generator output ([38ee369](https://github.com/sebastian-software/ardo/commit/38ee369990b5f255b02accfd3a7d2f771929cadf))
* migrate from TanStack Start to React Router 7 ([b9e66ee](https://github.com/sebastian-software/ardo/commit/b9e66ee7e7a90d499c3ea7e85f735a59cae644dd))
* rename theme to ui, add Hero/Features, use ardo- prefix ([2202661](https://github.com/sebastian-software/ardo/commit/22026618b071593387345d40301d2dc6962ec57c))
* update code comments from TanStack to React Router ([bfe0f35](https://github.com/sebastian-software/ardo/commit/bfe0f351a2fa692871dc20241c0c11a38e3e35b3))
* use system fonts instead of Google Fonts ([8cc3c88](https://github.com/sebastian-software/ardo/commit/8cc3c88779256353656d8defa0f659915818b0ea))


### Documentation

* update READMEs for React Router migration ([cfb2e38](https://github.com/sebastian-software/ardo/commit/cfb2e38318bfd8906e8c06ae46042878a9120897))

## [1.2.3](https://github.com/sebastian-software/ardo/compare/ardo-v1.2.2...ardo-v1.2.3) (2026-01-29)


### Bug Fixes

* also auto-detect tsconfig.json in package root ([d44bc67](https://github.com/sebastian-software/ardo/commit/d44bc6748134fc92d09d04f2a4f443ae9f4a9670))

## [1.2.2](https://github.com/sebastian-software/ardo/compare/ardo-v1.2.1...ardo-v1.2.2) (2026-01-29)


### Bug Fixes

* auto-detect package root for TypeDoc entry points ([dd46e3a](https://github.com/sebastian-software/ardo/commit/dd46e3acb3064fbfbd317a006627341a770fd5cc))
* don't crash dev server when TypeDoc fails ([93edd20](https://github.com/sebastian-software/ardo/commit/93edd20b2058cdf74f23acd23f163273b8133f46))
* use ../src/index.ts as default TypeDoc entry point ([c52b42f](https://github.com/sebastian-software/ardo/commit/c52b42fb8618717790d26276fb04acf5d123f4cc))

## [1.2.1](https://github.com/sebastian-software/ardo/compare/ardo-v1.2.0...ardo-v1.2.1) (2026-01-29)


### Bug Fixes

* add logo, navigation and improve docs sidebar ([f8d574d](https://github.com/sebastian-software/ardo/commit/f8d574d604217ae4d0f8b2e023455651b8416539))

## [1.2.0](https://github.com/sebastian-software/ardo/compare/ardo-v1.1.1...ardo-v1.2.0) (2026-01-29)


### Features

* auto-detect GitHub Pages base path from git remote ([995613b](https://github.com/sebastian-software/ardo/commit/995613bc1bd4635c351ebf05b36dd0888f0f5be9))


### Bug Fixes

* update templates and docs for GitHub Pages auto-detection ([aa372a9](https://github.com/sebastian-software/ardo/commit/aa372a970859f1fbd6b1503e297b569e60e71be4))

## [1.1.1](https://github.com/sebastian-software/ardo/compare/ardo-v1.1.0...ardo-v1.1.1) (2026-01-29)


### Bug Fixes

* remove route group wrapper to fix root path matching ([fffb3bf](https://github.com/sebastian-software/ardo/commit/fffb3bf0fd27aad7ec2a7b9b3f2e02c6eb067fdb))

## [1.1.0](https://github.com/sebastian-software/ardo/compare/ardo-v1.0.2...ardo-v1.1.0) (2026-01-29)


### Features

* add llms.txt and llms-full.txt for LLM-optimized documentation ([7a43f16](https://github.com/sebastian-software/ardo/commit/7a43f162410409ea9c7e6ff56e93a2138c6e427c))
* auto-generate TanStack route files to hide implementation detail ([2be55ea](https://github.com/sebastian-software/ardo/commit/2be55ea1d207a5e4c3fb731381b667d8b10e4fff))
* integrate create-ardo into release process, add deployment guide ([b313d06](https://github.com/sebastian-software/ardo/commit/b313d068ab5ea13d49ffb1157af59941e5c548b0))


### Bug Fixes

* add CSS for Shiki syntax highlighting dual-theme support ([aae6e22](https://github.com/sebastian-software/ardo/commit/aae6e2218a95f0c418e037650ee609d939154d52))
* add right padding to content area to prevent TOC overlap ([84d7e1d](https://github.com/sebastian-software/ardo/commit/84d7e1d3eafa27a68ca125a79bc66f5216fa9fdd))
* disable crawlLinks to fix prerender with base path ([ef6d378](https://github.com/sebastian-software/ardo/commit/ef6d378534787cefd862c2146d79856e059a2242))
* disable crawlLinks to fix prerender with base path ([6c4fabf](https://github.com/sebastian-software/ardo/commit/6c4fabf75cc6a3f179c1c67d0da492b10edaf900))
* remove background-color from Shiki spans to preserve code block styling ([149426b](https://github.com/sebastian-software/ardo/commit/149426bdd33386bca9f91e9791df14d233ed7dd4))
* resolve routes config early without external config file ([0424e34](https://github.com/sebastian-software/ardo/commit/0424e343bbf62c221a3b190a6edea0091ac1fbee))
* update logo with corrected export ([8e1147f](https://github.com/sebastian-software/ardo/commit/8e1147f5cd3ccb0db88d933f09f724ca661bff17))
* updated deps ([cae1da1](https://github.com/sebastian-software/ardo/commit/cae1da121dd950c86d7ce386795856e3355fb7dd))


### Code Refactoring

* integrate all plugins into ardo(), remove separate config file ([6d23a44](https://github.com/sebastian-software/ardo/commit/6d23a4443d4337fd8921e696c30906af0cfaafdd))
* migrate to JSX-first architecture with explicit props ([ff84d30](https://github.com/sebastian-software/ardo/commit/ff84d3036bd6c7f8101e023043ad44b85722ef1d))
* move boilerplate from plugin to scaffold template ([ada3a39](https://github.com/sebastian-software/ardo/commit/ada3a391a3f0f35a2c616e7fb4a0d91dee5c7efe))
* move TanStack and React plugin to regular dependencies ([9703453](https://github.com/sebastian-software/ardo/commit/970345364596858fec18663b98580677d1953f36))
* replace manual API docs with TypeDoc generation ([c4511b1](https://github.com/sebastian-software/ardo/commit/c4511b1662e0d24245b448675b8888f7d98b34cf))
* use wildcard versions for framework dependencies ([750a600](https://github.com/sebastian-software/ardo/commit/750a600d08a856090e9d2fd40ea069e9026458f4))

## [1.0.2](https://github.com/sebastian-software/ardo/compare/ardo-v1.0.1...ardo-v1.0.2) (2026-01-23)


### Bug Fixes

* generate routes in config hook before TanStack Router scans ([e4e0eaa](https://github.com/sebastian-software/ardo/commit/e4e0eaa3591ed0dd37d96a9206ad3960b9944f64))
* resolve ESLint unused variable errors ([3c4795d](https://github.com/sebastian-software/ardo/commit/3c4795d36af73c9016f775597776be513e237674))


### Tests

* add unit tests for config, toc, and containers ([e915d3c](https://github.com/sebastian-software/ardo/commit/e915d3c21d53fb1cb58a7e86c67ca62aa0436631))
