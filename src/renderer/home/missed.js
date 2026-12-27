// What a page's part tells while the page is still being made. Nobody there hears it yet, and without it the page would
// go on showing what was true a moment ago, such as a guide without the part that was finished meanwhile.
const MOST = 50; // a part that tells of every step would fill it; what came last is what counts

export class Missed {
  constructor() {
    this.name = null;
    this.list = [];
  }

  /** This page is being made from now on. One that is overtaken by it needs nothing any more. */
  wait(name) {
    this.name = name;
    this.list = [];
  }

  keep(name, data) {
    if (name !== this.name) return;
    this.list.push(data);
    if (this.list.length > MOST) this.list.shift();
  }

  /** The page is there: its ears get all of it, in the order in which it came. */
  hand(name, ears) {
    if (name !== this.name) return;
    const { list } = this;
    this.wait(null);
    for (const data of list) for (const fn of ears) fn(data);
  }
}
