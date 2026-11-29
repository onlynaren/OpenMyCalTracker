import type { PrepStyle } from '../types';

export interface ComboPreset {
  id: string;
  name: string;
  subtitle: string;
  items: Array<{ foodId: string; quantity: number; prepStyle: PrepStyle }>;
}

export const COMBO_PRESETS: ComboPreset[] = [
  {
    id: 'combo_idli_vada',
    name: 'Classic Idli Vada Breakfast',
    subtitle: '2 Idlis + 1 Medu Vada + Tiffin Sambar + Coconut Chutney',
    items: [
      { foodId: 'si_idli', quantity: 2, prepStyle: 'standard' },
      { foodId: 'si_medu_vada', quantity: 1, prepStyle: 'standard' },
      { foodId: 'ss_tiffin_sambar', quantity: 1, prepStyle: 'standard' },
      { foodId: 'ss_coconut_chutney', quantity: 1, prepStyle: 'standard' }
    ]
  },
  {
    id: 'combo_masala_dosa',
    name: 'Masala Dosa Set',
    subtitle: '1 Masala Dosa + Tiffin Sambar + Coconut & Red Chutney',
    items: [
      { foodId: 'si_masala_dosa', quantity: 1, prepStyle: 'standard' },
      { foodId: 'ss_tiffin_sambar', quantity: 1, prepStyle: 'standard' },
      { foodId: 'ss_coconut_chutney', quantity: 1, prepStyle: 'standard' },
      { foodId: 'ss_red_chutney', quantity: 0.5, prepStyle: 'standard' }
    ]
  },
  {
    id: 'combo_pongal_vada',
    name: 'Pongal + Vada Combo',
    subtitle: '1 Ven Pongal + 1 Medu Vada + Sambar + Coconut Chutney',
    items: [
      { foodId: 'si_ven_pongal', quantity: 1, prepStyle: 'standard' },
      { foodId: 'si_medu_vada', quantity: 1, prepStyle: 'standard' },
      { foodId: 'ss_tiffin_sambar', quantity: 1, prepStyle: 'standard' },
      { foodId: 'ss_coconut_chutney', quantity: 1, prepStyle: 'standard' }
    ]
  },
  {
    id: 'combo_si_meals',
    name: 'South Indian Lunch Meals',
    subtitle: '2 katori Rice + Sambar + Rasam + Poriyal + Curd + Appalam',
    items: [
      { foodId: 'rm_steamed_white_rice', quantity: 2, prepStyle: 'standard' },
      { foodId: 'ss_meals_sambar', quantity: 1, prepStyle: 'standard' },
      { foodId: 'ss_rasam', quantity: 1, prepStyle: 'standard' },
      { foodId: 'ss_poriyal', quantity: 1, prepStyle: 'standard' },
      { foodId: 'ss_curd', quantity: 0.5, prepStyle: 'standard' },
      { foodId: 'ss_appalam', quantity: 1, prepStyle: 'standard' }
    ]
  },
  {
    id: 'combo_chapati_dal_paneer',
    name: 'North Indian Dinner',
    subtitle: '2 Chapatis + Dal Tadka + Palak Paneer',
    items: [
      { foodId: 'pi_chapati', quantity: 2, prepStyle: 'standard' },
      { foodId: 'pi_dal_tadka', quantity: 1, prepStyle: 'standard' },
      { foodId: 'pi_palak_paneer', quantity: 1, prepStyle: 'standard' }
    ]
  },
  {
    id: 'combo_kaapi_snack',
    name: 'Evening Filter Coffee + Sundal',
    subtitle: '1 Filter Coffee + 1 katori Chickpea Sundal',
    items: [
      { foodId: 'sb_filter_coffee', quantity: 1, prepStyle: 'standard' },
      { foodId: 'sb_sundal', quantity: 1, prepStyle: 'standard' }
    ]
  }
];
