# Organum 1.22.7 · Select the link, return to the source

I saved two links from a post on X. A week later I could find one of them, but what I really wanted was the post and the other link.

That’s the problem this update tackles. **Select links right on the page, save them together, and keep the path back to where you found them.**

[Chrome Web Store](https://chromewebstore.google.com/detail/bbodkciibchdagaiomlfleeniodbldjj) · [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/7787aee87d084975832d/) · [Español](ES.md)

## Try it with two links from one post

1. On a regular webpage, click the pinned Organum icon or press **Alt + Shift + O**. If the shortcut is already taken, use the extension shortcut settings.
2. Activate the pointer in the dock. Click the two links you want. The tray count updates as you go. Review the tray and remove anything you don’t need.
3. Choose a collection, turn on **Keep source**, and save. You can also create a collection on the spot.

![Selecting two links from one post and saving them together](media/selection.gif)

## Found on

Open **Link details → Found on** for one of those bookmarks. Open the recorded page or follow the related links to find the other bookmark from that same source.

This works for links saved with a source. Organum can’t reconstruct a missing origin from an older bookmark. Some sites expose only the page address, shorten a destination, or require a sign-in to revisit a post.

![Opening a saved link, finding its companion and returning to the original post](media/source.gif)

## One dock for the ways you save

Save the current page, choose open tabs, or pick individual links. The dock handles the collection picker, search and confirmation in place. Move it to any edge of the screen. Organum still replaces your new tab. On restricted pages where the dock can’t run, use the library.

![Opening the dock, saving a page, choosing tabs and moving the dock](media/dock.gif)

## Back in the library

- **Organize later** keeps quick saves together. A group tells you whether it came from open tabs or selected links. Move the whole group to a collection, create a new one, or choose just a few links. The rest stay in place.
- **All links** has a refreshed layout for browsing larger libraries. **Tags** lets you create a tag and apply it to multiple links at once, combine tags to narrow the results, and find untagged links.
- **Overview** shows when you saved your links. Records without a usable date are listed separately from the activity chart.
- **Performance and polish** include changes to reordering links in large spaces, more stable collection controls, compact labels and better handling of long lists and narrow windows. The dock also has keyboard hints and clearer save confirmations.

## Turn on covers and source references

Open the menu beside **Local library → Settings** in Organum. The gear on the dock controls the dock itself.

- **Link covers → Get covers automatically**. Review the optional site permission. Organum may contact HTTPS sites and image hosts to retrieve previews. Some sites block images. **Capture the tab when saving** is a separate option. It may include private content visible on screen.
- **Keep source when saving in batches**. Enable it for future selections. Check **Keep source** before saving an individual batch. Source references can include private page addresses and appear in JSON backups. Review a backup before sharing it.

## Updating safely

Use **Local library → Export JSON → Entire library** first. Keep that file somewhere private. Update the existing installation in the same browser profile. **Do not uninstall first.** Check your collections, tags and pinned items after updating.

Moving from an unpacked build to a store install or changing profiles? Keep the original installation disabled until you’ve imported the JSON backup into the new installation and verified your links. Preview caches are separate from your bookmarks.

The demos are animated prototypes. Site layouts and available metadata vary. Organum remains free, MIT-licensed and local to your browser, with no account required.
