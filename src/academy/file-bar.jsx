/**
 * The bar at the top with the File menu and the project title. Copyright (C) 2026 TinyCodeCamp. GPL-3.0.
 */
import PropTypes from 'prop-types';
import React from 'react';
import {connect} from 'react-redux';
import ProjectTitleInput from '../components/menu-bar/project-title-input.jsx';
import {setProjectChanged} from '../reducers/project-changed';
import {setProjectTitle} from '../reducers/project-title';
import {getIsShowingProject} from '../reducers/project-state';
import log from '../lib/log';
import {isReady, saveToComputer, loadFromComputer, replaceProject, explainLoadError} from './project-files';
import {startBackups, findLastSession, loadLastSession, forgetLastSession} from './last-session';

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

class FileBar extends React.Component {
    constructor (props) {
        super(props);
        this.state = {open: false, dialog: null, note: ''};
        for (const name of ['handleSave', 'handlePick', 'handleFile', 'handleKey', 'handleLeave', 'handleOutside',
            'handleToggle', 'handleMenuKey', 'handleRestore', 'closeDialog', 'setMenu', 'setInput', 'setDialog']) {
            this[name] = this[name].bind(this);
        }
    }
    componentDidMount () {
        // Capture, so scripts and the block editor never see the shortcut.
        window.addEventListener('keydown', this.handleKey, true);
        window.addEventListener('beforeunload', this.handleLeave);
        document.addEventListener('pointerdown', this.handleOutside, true);
        startBackups(this.props.vm, () => ({
            ready: this.props.ready, changed: this.props.changed, title: this.props.title
        }));
        if (this.props.ready) this.offerLastSession();
    }
    componentDidUpdate (prevProps) {
        if (this.props.ready && !prevProps.ready) this.offerLastSession();
        if (this.props.changed && !prevProps.changed && this.state.note) this.setState({note: ''});
    }
    componentWillUnmount () {
        window.removeEventListener('keydown', this.handleKey, true);
        window.removeEventListener('beforeunload', this.handleLeave);
        document.removeEventListener('pointerdown', this.handleOutside, true);
    }
    get store () {
        return window.ReduxStore;
    }
    setMenu (el) {
        this.menu = el;
    }
    setInput (el) {
        this.input = el;
    }
    setDialog (el) {
        if (!el || el.open) return;
        el.showModal();
        // Otherwise the first button gets the focus, and Enter would throw a backup away.
        el.querySelector('.academy-dialog-yes').focus();
    }
    showError (title, text) {
        this.setState({dialog: {title, text, yes: 'OK'}});
    }
    closeDialog () {
        const {dialog} = this.state;
        this.setState({dialog: null});
        if (dialog && dialog.onNo) dialog.onNo();
    }
    async offerLastSession () {
        if (this.offered) return;
        this.offered = true;
        const last = await findLastSession();
        // Leave it alone if work has already started.
        if (!last || this.props.changed || this.state.dialog) return;
        this.setState({dialog: {
            title: 'Restore last session?',
            text: `“${last.title || 'Untitled project'}” was not saved to your computer. This browser kept a backup from ${
                new Date(last.created * 1000).toLocaleString([], {dateStyle: 'medium', timeStyle: 'short'})}.`,
            yes: 'Restore last session',
            no: 'Start new',
            onYes: () => this.handleRestore(last),
            onNo: forgetLastSession
        }});
    }
    async handleRestore ({id, title}) {
        try {
            await replaceProject(this.store, vm => loadLastSession(vm, id));
            this.store.dispatch(setProjectTitle(title));
            // It still isn't in a file.
            this.store.dispatch(setProjectChanged());
        } catch (e) {
            log.error(e);
            this.showError('The backup could not be restored', 'It may be damaged. The editor still works as usual.');
        }
    }
    async handleSave () {
        this.setState({open: false});
        if (!isReady(this.store) || this.saving) return;
        // A title that is still being typed counts.
        if (document.activeElement && document.activeElement.closest('.academy-file-bar')) document.activeElement.blur();
        this.saving = true;
        try {
            await saveToComputer(this.store);
            forgetLastSession();
            this.setState({note: 'Saved to your computer'});
        } catch (e) {
            log.error(e);
            this.showError('The project could not be saved', 'Please try again. Keep this tab open so you don’t lose your work.');
        }
        this.saving = false;
    }
    handlePick () {
        this.setState({open: false});
        if (!isReady(this.store)) return;
        this.input.value = '';
        this.input.click();
    }
    handleFile () {
        const [file] = this.input.files;
        if (!file) return;
        this.setState({dialog: {
            title: 'Replace the current project?',
            text: `“${file.name}” will take its place. Any unsaved changes will be lost.`,
            yes: 'Load project',
            no: 'Cancel',
            onYes: () => this.load(file)
        }});
    }
    async load (file) {
        try {
            await loadFromComputer(this.store, file);
            forgetLastSession();
        } catch (e) {
            log.error(e);
            this.showError(`“${file.name}” could not be loaded`, `${explainLoadError(e)} Your current project is still open.`);
        }
    }
    handleToggle () {
        this.setState(s => ({open: !s.open}));
    }
    handleOutside (e) {
        if (this.state.open && !this.menu.contains(e.target)) this.setState({open: false});
    }
    handleMenuKey (e) {
        const items = [...this.menu.querySelectorAll('[role="menuitem"]')];
        const at = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            this.setState({open: true}, () => {
                const all = [...this.menu.querySelectorAll('[role="menuitem"]')];
                all[at < 0 ? 0 : (at + step + all.length) % all.length].focus();
            });
        }
    }
    handleKey (e) {
        // Here and not on the menu, because the block editor likes to take the focus.
        if (e.key === 'Escape' && this.state.open) {
            e.stopPropagation();
            this.setState({open: false});
            this.menu.querySelector('button').focus();
            return;
        }
        const command = isMac ? e.metaKey : e.ctrlKey;
        if (!command || e.altKey || e.shiftKey || (e.key.toLowerCase() !== 's' && e.code !== 'KeyS')) return;
        // Other layouts put another letter on the S key: that is a different shortcut.
        if (/^[a-z]$/i.test(e.key) && e.key.toLowerCase() !== 's') return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat && !this.state.dialog) this.handleSave();
    }
    handleLeave (e) {
        if (!this.props.changed) return;
        e.preventDefault();
        e.returnValue = true;
    }
    renderDialog () {
        const {dialog} = this.state;
        if (!dialog) return null;
        const accept = () => {
            this.setState({dialog: null});
            if (dialog.onYes) dialog.onYes();
        };
        const cancel = e => {
            e.preventDefault();
            this.closeDialog();
        };
        return (
            <dialog
                aria-labelledby="academy-dialog-title"
                className="academy-dialog"
                key={dialog.title}
                ref={this.setDialog}
                onCancel={cancel}
            >
                <h2 id="academy-dialog-title">{dialog.title}</h2>
                <p>{dialog.text}</p>
                <div>
                    {dialog.no ? <button onClick={this.closeDialog}>{dialog.no}</button> : null}
                    <button
                        className="academy-dialog-yes"
                        onClick={accept}
                    >{dialog.yes}</button>
                </div>
            </dialog>
        );
    }
    render () {
        const {open, note} = this.state;
        return (
            <header className="academy-file-bar">
                <div
                    className="academy-file"
                    ref={this.setMenu}
                    onKeyDown={this.handleMenuKey}
                >
                    <button
                        aria-expanded={open}
                        aria-haspopup="menu"
                        className="academy-file-button"
                        onClick={this.handleToggle}
                    >
                        {'File'}
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 12 8"
                        ><path d="M1 1l5 5 5-5" /></svg>
                    </button>
                    {open ? (
                        <div
                            aria-label="File"
                            className="academy-file-menu"
                            role="menu"
                        >
                            <button
                                role="menuitem"
                                onClick={this.handleSave}
                            >{'Save to your computer'}<kbd>{isMac ? '⌘S' : 'Ctrl+S'}</kbd></button>
                            <button
                                role="menuitem"
                                onClick={this.handlePick}
                            >{'Load from your computer'}</button>
                        </div>
                    ) : null}
                    <input
                        accept=".sb3,.sb2,.sb"
                        aria-label="Project file"
                        hidden
                        ref={this.setInput}
                        type="file"
                        onChange={this.handleFile}
                    />
                </div>
                <ProjectTitleInput className="academy-title" />
                <span
                    className="academy-note"
                    role="status"
                >{this.props.changed ? 'Unsaved changes' : note}</span>
                <a
                    className="academy-bar-source"
                    href="source.html"
                    rel="noreferrer"
                    target="_blank"
                >{'Open source'}</a>
                {this.renderDialog()}
            </header>
        );
    }
}

FileBar.propTypes = {
    changed: PropTypes.bool,
    ready: PropTypes.bool,
    title: PropTypes.string,
    vm: PropTypes.shape({on: PropTypes.func})
};

export default connect(state => ({
    changed: state.scratchGui.projectChanged,
    ready: getIsShowingProject(state.scratchGui.projectState.loadingState),
    title: state.scratchGui.projectTitle,
    vm: state.scratchGui.vm
}))(FileBar);
