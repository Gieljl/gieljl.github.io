import * as React from "react";
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import StyleIcon from "@mui/icons-material/Style";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import {
  ActiveGame,
  GAMES,
  useGameSelection, MORDAUNTED_URL } from "./gameSelectionContext";
import { useRegicide } from "../regicide/RegicideContext";
import { useFlip7 } from "../flip7/Flip7Context";
import { RegicideLogo } from "../regicide/RegicideLogo";
import { Flip7Logo } from "../flip7/Flip7Logo";
import { MordauntedLogo } from "./MordauntedLogo";

interface Props {
  open: boolean;
  onClose: () => void;
}

const ICONS: Record<ActiveGame, React.ReactNode> = {
  yasat: <StyleIcon sx={{ fontSize: 40 }} />,
  regicide: <RegicideLogo size={40} />,
  flip7: <Flip7Logo size={40} />,
  mordaunted: <MordauntedLogo size={40} />,
};

export const GameSwitcherDialog: React.FC<Props> = ({ open, onClose }) => {
  const { activeGame, setActiveGame } = useGameSelection();
  const regicide = useRegicide();
  const flip7 = useFlip7();

  const pick = (game: ActiveGame) => {
    // Mordaunted lives on its own site now.
    if (game === "mordaunted") {
      window.location.assign(MORDAUNTED_URL);
      return;
    }
    setActiveGame(game);
    regicide.setOpen(game === "regicide");
    flip7.setOpen(game === "flip7");
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle sx={{ pr: 6 }}>
        Switch game
        <IconButton
          aria-label="close"
          onClick={onClose}
          sx={{ position: "absolute", right: 8, top: 8 }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {(Object.values(GAMES) as Array<typeof GAMES[ActiveGame]>).map(
            (def) => {
              const selected = def.id === activeGame;
              return (
                <Button
                  key={def.id}
                  variant={selected ? "contained" : "outlined"}
                  onClick={() => pick(def.id)}
                  sx={{
                    justifyContent: "flex-start",
                    textTransform: "none",
                    p: 2,
                    borderColor: def.darkColor,
                    color: selected ? undefined : def.darkColor,
                    bgcolor: selected ? def.darkColor : undefined,
                    "&:hover": {
                      bgcolor: selected ? def.darkColor : undefined,
                      borderColor: def.darkColor,
                      opacity: 0.9,
                    },
                  }}
                >
                  <Stack
                    direction="row"
                    spacing={2}
                    alignItems="center"
                    sx={{ width: "100%" }}
                  >
                    <Box
                      sx={{
                        color: selected ? "#222" : def.darkColor,
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      {ICONS[def.id]}
                    </Box>
                    <Stack sx={{ flexGrow: 1, textAlign: "left" }}>
                      <Typography
                        variant="h6"
                        sx={{ color: selected ? "#222" : def.darkColor }}
                      >
                        {def.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{
                          color: selected ? "#222" : "text.secondary",
                        }}
                      >
                        {def.tagline}
                      </Typography>
                    </Stack>
                    {selected && (
                      <CheckCircleIcon sx={{ color: "#222" }} />
                    )}
                  </Stack>
                </Button>
              );
            },
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export default GameSwitcherDialog;
