import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ItemPictureComponent } from '../../Mochila/ItemPicture/item-picture';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';

/** The slot of the table being filled */
export type PickerSlot = {
  row: number;
  column: number;
  item: { name: string; count: number } | null;
};

/** A material, with the units that are not on the table */
export type PickerMaterial = { id: string; name: string; left: number };

export type PickerRecipe = { id: string; name: string };

/**
 * What the slot of a phone can take: the materials last used, all of them, and the recipe items
 * still to be used. Each tap adds a unit
 */
@Component({
  selector: 'app-material-picker',
  templateUrl: './material-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslatePipe, ItemPictureComponent],
  host: { class: 'flex flex-col gap-3' },
})
export class MaterialPickerComponent {
  readonly slot = input.required<PickerSlot>();
  readonly recent = input.required<readonly PickerMaterial[]>();
  readonly materials = input.required<readonly PickerMaterial[]>();
  readonly recipes = input.required<readonly PickerRecipe[]>();
  readonly busy = input(false);
  readonly pick = output<string>();
  readonly emptied = output<void>();
  readonly use = output<string>();
}
