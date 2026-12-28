'use strict';
// Whether somebody is on a photo, read from the direction that stands for it: 512 weights and a start. They were found with
// 2,000 photos of COCO val2017, whose labels (cocodataset.org, CC BY 4.0) say where people are; none of the photos is in here.
// Above 0 there more likely is somebody, below more likely nobody. How often it is right stands in test/photos-bench.md.
const WEIGHTS = new Int8Array(Buffer.from('CCAs7BUCC/20Fxz05iHw6AUA/iDlF+vhEvX4BQQBDfQUA0D1BhwN9Qf7/QA4+eYSDQgE/+YECxDfDv4dCeoHL+0b8/8N+ub77Q0s3A/8/fYd/uLlBPkE9vjpChX8C/oC+Ozn3vbsCNgG8uUHE/rmJO8B/wjxBPQPDQjq7B0ZDBD66vAAFgAkMQYV9ewQCxEF3EoA9fvwAxsHAAct2AD0/PACCQ4eA/sMGAvMEvcLEw4E/eAO4Oj76gsI+O4F+tDw9A/k+t8f+wH4+gz3EOjPBgQeEv36BRHi+AL3Ef8NHSER7QkgDhIPHwgS5/bvGgn6/xMB+wzkED0QHw3r/BcJ9vXxBv0d+hT4EfvV9+z77wcxASLqAPb+OuETAPkD99YABPnM4vwM9e4MFYEOAADrEPvj/w3/+wAj++cM9f0I/+gGGwtEAoUI1AH9DRwW9xL73QL/CBTz/fX/ESYbBgD65wMW7Anvlj0EL9v1EA4xCyJL8hMN5Rv5QfQA+w33IPT5EMzu7vT1+QztDArv+SYk9APmIRfZAwcFDwHt5AMGDif88Q37zy4f6QhEJhPu7hEd/wkL7gcTHOr6Ef/nLN3z/hr5Af8O7wzlIwjb9vwH5+QT6fQD+BwBLN4DCxD7EPTbF+LiweTn9Bv59Q8WBgEi3fATLRkOGP77PNnkJfUkGfE=', 'base64'));
const SCALE = 0.04387728, START = 0.237394;

/** @param vectors all of them in one piece  @param at where this one begins  @param size what makes it one long */
function somebody(vectors, at, size) {
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += WEIGHTS[i] * vectors[at + i];
  return sum * size * SCALE + START;
}

module.exports = { somebody };
