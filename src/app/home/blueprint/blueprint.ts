import { Component } from '@angular/core';

/**
 * Real room sizes of Vincent House (drawing JR0080), in feet — the same data
 * the 3D model in /house/vincent-house.html is built from.
 * [name, x0, x1, z0, z1]: x runs left→right, z back→front of the plot.
 */
const ROOMS: [string, number, number, number, number][] = [
  ['Bedroom 1', 0, 10, 3.5, 23.5], ['Bedroom 2', 10.5, 20.5, 3.5, 23.5], ['Corridor', 21, 28, 3.5, 24],
  ['Store', 28.5, 37.5, 3.5, 8.5], ['Toilet 1', 28.5, 37.5, 9, 14], ['Toilet 2', 28.5, 37.5, 14.5, 19.5],
  ['Laundry Area', 28.5, 37.5, 20, 26], ['Passage', 0, 28, 24, 28], ['Kitchen', 28.5, 37.5, 26.5, 40.5],
  ['Bedroom 3', 16, 28, 28.5, 40.5], ['Dining', 0, 15.5, 28.5, 52], ['Living Room', 16, 28, 41, 61.5],
  ['Bedroom 4', 0, 15.5, 52.5, 61.5], ['Front Porch', -0.5, 41.5, 62, 72], ['Side Yard', 28.5, 41, 41, 62],
  ['Rear Passage', 0, 41, 0, 3], ['Side Passage', 38, 41, 3, 41],
];
const OUTDOOR = new Set(['Front Porch', 'Side Yard', 'Rear Passage', 'Side Passage']);
export const WALL_LAYERS = 12;

interface Room { name: string; x: number; z: number; w: number; d: number; out: boolean; }
interface Label { name: string; cx: number; cz: number; fs: number; size: string; rot: string; }

/**
 * The hero blueprint. Rendered as plain SVG (so it is in the prerendered HTML
 * and visible before any script runs); the home page's motion code then draws
 * it, tilts it and raises the stacked wall layers into a 3D massing.
 */
@Component({
  selector: 'app-blueprint',
  standalone: true,
  templateUrl: './blueprint.html',
  styleUrl: './blueprint.css',
})
export class BlueprintComponent {
  readonly rooms: Room[] = ROOMS.map(([name, x0, x1, z0, z1]) => ({
    name, x: x0, z: z0, w: x1 - x0, d: z1 - z0, out: OUTDOOR.has(name),
  }));
  readonly indoor = this.rooms.filter((r) => !r.out);
  readonly labels: Label[] = this.rooms
    .filter((r) => r.w >= 6 || r.d >= 6)
    .map((r) => {
      const vertical = r.w < 5;
      const cx = r.x + r.w / 2, cz = r.z + r.d / 2;
      return {
        name: r.name, cx, cz,
        fs: +Math.min(1.25, (vertical ? r.d : r.w) / (r.name.length * 0.78)).toFixed(3),
        size: !r.out && r.w >= 6 ? `${Math.round(r.w)}' × ${Math.round(r.d)}'` : '',
        rot: vertical ? `rotate(-90 ${cx} ${cz})` : '',
      };
    });
  readonly layers = Array.from({ length: WALL_LAYERS }, (_, i) => i + 1);
  readonly top = WALL_LAYERS;
}
