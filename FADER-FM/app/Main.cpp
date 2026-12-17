// FADER FM - application autonome.
// Options de ligne de commande :
//   FADER FM.exe [fichier]                          ouvre un morceau au demarrage
//   FADER FM.exe --screenshot sortie.png [fichier]  capture de l'interface (verification)

#include <JuceHeader.h>

#include "MainComponent.h"

class FaderFMApplication : public juce::JUCEApplication
{
public:
    const juce::String getApplicationName() override { return "FADER FM"; }
    const juce::String getApplicationVersion() override { return ProjectInfo::versionString; }
    bool moreThanOneInstanceAllowed() override { return true; }

    void initialise(const juce::String& commandLine) override
    {
        auto args = juce::StringArray::fromTokens(commandLine, true);
        args.trim();
        args.removeEmptyStrings();
        for (auto& a : args) a = a.unquoted();

        juce::File screenshot, file;
        int tab = 0;
        for (int i = 0; i < args.size(); ++i)
        {
            if (args[i] == "--tab" && i + 1 < args.size()) tab = args[++i].getIntValue();
            else if (args[i] == "--screenshot" && i + 1 < args.size()) screenshot = juce::File::getCurrentWorkingDirectory().getChildFile(args[++i]);
            else if (juce::File::getCurrentWorkingDirectory().getChildFile(args[i]).existsAsFile())
                file = juce::File::getCurrentWorkingDirectory().getChildFile(args[i]);
        }

        mainWindow = std::make_unique<MainWindow>();
        auto* mc = dynamic_cast<MainComponent*>(mainWindow->getContentComponent());
        if (mc != nullptr && file.existsAsFile()) mc->loadFile(file);

        if (screenshot != juce::File() && mc != nullptr)
        {
            mc->showModulePage(tab);
            mc->primeForScreenshot(4.0);
            juce::Timer::callAfterDelay(400, [this, mc, screenshot]
            {
                const auto img = mc->createComponentSnapshot(mc->getLocalBounds(), true, 1.0f);
                screenshot.deleteFile();
                juce::FileOutputStream os (screenshot);
                juce::PNGImageFormat().writeImageToStream(img, os);
                os.flush();
                quit();
            });
        }
    }

    void shutdown() override { mainWindow = nullptr; }
    void systemRequestedQuit() override { quit(); }

    void anotherInstanceStarted(const juce::String& commandLine) override
    {
        const juce::File f (commandLine.unquoted());
        if (auto* mc = mainWindow ? dynamic_cast<MainComponent*>(mainWindow->getContentComponent()) : nullptr)
            if (f.existsAsFile()) mc->loadFile(f);
    }

    class MainWindow : public juce::DocumentWindow
    {
    public:
        MainWindow() : DocumentWindow("FADER FM", juce::Colour(0xff050607), DocumentWindow::allButtons)
        {
            setUsingNativeTitleBar(true);
            setContentOwned(new MainComponent(), true);
            setResizable(true, true);
            setResizeLimits(1200, 780, 3840, 2160);
           #if JUCE_IOS || JUCE_ANDROID
            setFullScreen(true);
           #else
            centreWithSize(getWidth(), getHeight());
           #endif
            setVisible(true);
        }

        void closeButtonPressed() override { JUCEApplication::getInstance()->systemRequestedQuit(); }

    private:
        JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(MainWindow)
    };

private:
    std::unique_ptr<MainWindow> mainWindow;
};

START_JUCE_APPLICATION(FaderFMApplication)
