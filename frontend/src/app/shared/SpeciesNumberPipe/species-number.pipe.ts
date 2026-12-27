import { Pipe, PipeTransform } from '@angular/core';

/** `{{ id | speciesNumber }}`: a number of the Pokédex with three digits at least, as 001 or 1025 */
@Pipe({ name: 'speciesNumber' })
export class SpeciesNumberPipe implements PipeTransform {
  transform(id: number): string {
    return String(id).padStart(3, '0');
  }
}
