import base from '@primeuix/themes/aura/base';
import button from '@primeuix/themes/aura/button';
import inputtext from '@primeuix/themes/aura/inputtext';
import message from '@primeuix/themes/aura/message';
import password from '@primeuix/themes/aura/password';

/**
 * Aura with the styles of the PrimeNG components in use only: the full preset ships all of
 * them in the initial bundle. Add the entry of every new PrimeNG component here, or it
 * renders without its colors and spacing.
 */
export const PokeGamePreset = {
  ...base,
  components: { button, inputtext, message, password },
};
