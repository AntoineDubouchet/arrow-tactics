// Pas de fenetre console supplementaire en version compilee (release) sous Windows : NE PAS RETIRER.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
  arrow_tactics_lib::run();
}
